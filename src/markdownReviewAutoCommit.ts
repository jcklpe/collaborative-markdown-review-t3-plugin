export type ReviewCommitRequest = {
  subject: "Resolve Markdown discussion" | "Reopen Markdown discussion";
  complete: (sha?: string) => void;
};

export type ReviewCommitTarget = { cwd: string; path: string; branch: string };

export async function saveAndCommitReview(
  before: string,
  after: string,
  operations: {
    cleanCheckout: () => Promise<ReviewCommitTarget | undefined>;
    save: (waitForConfirmation: boolean) => Promise<boolean>;
    verifiedDiff: (target: ReviewCommitTarget) => Promise<{ oldContents: string; newContents: string } | undefined>;
    commit: (target: ReviewCommitTarget) => Promise<string | undefined>;
  },
): Promise<string | undefined> {
  // A Git failure must still use the normal file-save path.
  const target = await operations.cleanCheckout().catch(() => undefined);
  if (!(await operations.save(target !== undefined)) || !target) return undefined;
  const diff = await operations.verifiedDiff(target);
  if (before === after || diff?.oldContents !== before || diff.newContents !== after) return undefined;
  return operations.commit(target);
}
