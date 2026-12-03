/**
 * The credentials a CI job sets for the Vercel CLI. `VERCEL_ORG_ID` is the
 * Vercel CLI's name for the team ID.
 */
export function getEnvironmentCredentials(): {
  token?: string;
  teamId?: string;
  projectId?: string;
} {
  return {
    token: process.env.VERCEL_TOKEN || undefined,
    teamId:
      process.env.VERCEL_ORG_ID || process.env.VERCEL_TEAM_ID || undefined,
    projectId: process.env.VERCEL_PROJECT_ID || undefined,
  };
}
