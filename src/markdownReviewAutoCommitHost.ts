import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import { AuthSourceControlWriteScope } from "@t3tools/contracts";
import { workspaceRelativeFilePath } from "@t3tools/shared/path";
import { appAtomRegistry } from "~/rpc/atomRegistry";
import { reviewEnvironment } from "~/state/review";
import { readEnvironmentScope } from "~/state/session";
import { vcsActionManager, vcsEnvironment } from "~/state/vcs";
import { changeFileSaveSession, holdFileSaveSession, type FileSaveTarget, type FilePendingListener } from "./fileSaveSessions";
import { getProjectFileContents, optimisticFileAtom } from "./projectFilesQueryState";
import { saveAndCommitReview, type ReviewCommitRequest } from "./markdownReviewAutoCommit";

function waitForReviewSave(target: FileSaveTarget, contents: string): Promise<boolean> {
  const atom = optimisticFileAtom(target.environmentId, target.cwd, target.relativePath);
  const read = () => appAtomRegistry.get(atom);
  return new Promise((resolve) => {
    const finish = (confirmed: boolean) => {
      clearTimeout(timeout);
      unsubscribe();
      resolve(confirmed);
    };
    const timeout = setTimeout(() => finish(false), 8_000);
    const observe = (file: ReturnType<typeof read>): void => {
      if (file?.data.contents !== contents) finish(false);
      else if (file.saved) finish(true);
    };
    const unsubscribe = appAtomRegistry.subscribe(atom, observe);
    observe(read());
  });
}

export async function saveReviewWithGit(
  target: FileSaveTarget,
  probeCwd: string,
  absolutePath: string,
  before: string,
  after: string,
  request: ReviewCommitRequest,
  onPending: FilePendingListener,
): Promise<void> {
  const { environmentId, cwd, relativePath } = target;
  const release = holdFileSaveSession(target, onPending);
  const isLatest = () => getProjectFileContents(environmentId, cwd, relativePath) === after;
  const status = async (cwd: string) => {
    const result = await runAtomCommand(appAtomRegistry, vcsEnvironment.refreshLocalStatusForPicker, {
      environmentId, input: { cwd, omitResult: false },
    }, { signal: AbortSignal.timeout(2_500), reportFailure: false });
    return result._tag === "Success" && "workingTree" in result.value ? result.value : undefined;
  };
  let sha: string | undefined;
  try {
    sha = await saveAndCommitReview(before, after, {
      async cleanCheckout() {
        if (!readEnvironmentScope(environmentId, AuthSourceControlWriteScope)) return undefined;
        const result = await status(probeCwd);
        const root = result?.workingTree.rootPath;
        const path = root && workspaceRelativeFilePath(absolutePath, root);
        return result?.isRepo && result.refName && !result.hasWorkingTreeChanges && root && path && path !== "."
          ? { cwd: root, branch: result.refName, path }
          : undefined;
      },
      async save(wait) {
        if (!isLatest()) return false;
        changeFileSaveSession(target, after);
        return wait ? waitForReviewSave(target, after) : false;
      },
      async verifiedDiff(checkout) {
        const result = await status(checkout.cwd);
        const files = result?.workingTree.files;
        if (result?.refName !== checkout.branch || result.workingTree.rootPath !== checkout.cwd ||
          result.workingTree.filesOmitted || files?.length !== 1 || files[0]?.path !== checkout.path) return undefined;
        const diff = await runAtomCommand(appAtomRegistry, reviewEnvironment.diffFileContents, {
          environmentId,
          input: {
            cwd: checkout.cwd, sourceKind: "working-tree", changeType: "change",
            baseRef: "HEAD", headRef: null, oldPath: checkout.path, newPath: checkout.path,
          },
        }, { signal: AbortSignal.timeout(2_500), reportFailure: false });
        return diff._tag === "Success" ? diff.value : undefined;
      },
      async commit(checkout) {
        if (!isLatest()) return undefined;
        const result = await runAtomCommand(appAtomRegistry, vcsActionManager.runStackedAction({
          environmentId, cwd: checkout.cwd,
        }), {
          actionId: crypto.randomUUID(),
          action: "commit",
          expectedBranch: checkout.branch,
          filePaths: [checkout.path],
          commitMessage: request.subject,
        }, { reportFailure: false });
        return result._tag === "Success" && result.value.commit.status === "created"
          ? result.value.commit.commitSha
          : undefined;
      },
    });
  } finally {
    release();
    request.complete(sha);
  }
}
