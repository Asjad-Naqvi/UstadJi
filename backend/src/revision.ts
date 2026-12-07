// The deployment workflow stamps the packaged copy with the Git commit.
export const revision = process.env.RAILWAY_GIT_COMMIT_SHA || "local";
