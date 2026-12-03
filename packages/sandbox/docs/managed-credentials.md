# Managed credentials

Request a credential when you create a sandbox with `sandbox create`, `sandbox run`, or `sandbox sh`, and Vercel sets up the access for you. The credential stays outside the sandbox.

| Credential   | What the sandbox can do                                               | Status       |
| ------------ | --------------------------------------------------------------------- | ------------ |
| `npm`        | Install packages from your project's or team's private npm registries | Available    |
| `ai-gateway` | Call Vercel AI Gateway as the sandbox's project                       | Available    |
| `github`     | Use Git and the GitHub API on the repositories you name               | Experimental |

## npm

```sh
sandbox create --credentials=npm
```

Vercel uses the `NPM_TOKEN` or `NPM_RC` that your project or team already has. If it finds neither, creation fails with a `400` error. See [Sandbox Credentials](https://vercel.com/docs/sandbox/concepts/credentials) for where Vercel looks and what the credential covers.

## AI Gateway

```sh
sandbox create --credentials=ai-gateway
```

Code in the sandbox can call Vercel AI Gateway as the sandbox's project, with no API key inside the sandbox.

## GitHub

### Quick start

Run this inside a clone of a GitHub repository:

```sh
sandbox create --credentials=github
```

The sandbox starts with that repository cloned into a directory named after it. It can read issues, comment on them, open pull requests, and push. Those are the default actions: `github:issues:read`, `github:issues:comment`, `github:pull-request:create`, and `git:write`.

The CLI shows the request and asks before it creates anything. See [Confirmation](#confirmation).

### Choose the repository, actions, or account

| Option                                         | Meaning                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------- |
| `--credentials-github-repository <REPOSITORY>` | The repository, as `OWNER/REPOSITORY`. It is also cloned into the sandbox.      |
| `--credentials-github-actions <ACTION,...>`    | A comma-separated list that replaces the default actions, including Git access. |
| `--credentials-github-act-as <USER>`           | The GitHub account to act as: a username or a numeric user ID.                  |

```sh
sandbox create \
  --credentials-github-repository=acme/web \
  --credentials-github-actions=git:read,issues:read
```

- `--credentials=github` asks for the defaults, so you can't combine it with a `--credentials-github-*` option. To choose values yourself, leave `github` out of `--credentials`.
- `npm` and `ai-gateway` in `--credentials` work with the `--credentials-github-*` options.
- If you leave out `--credentials-github-repository`, the other two options apply to the repository of the current directory.
- If you leave out `--credentials-github-actions`, the sandbox gets the default actions.
- GitHub API actions can drop the `github:` prefix on the command line, so `issues:read` means `github:issues:read`. Git actions keep `git:`.
- A username made only of digits needs an `@` prefix. Without it, the CLI reads the digits as a user ID.

### Actions

| Action                               | Access                                             |
| ------------------------------------ | -------------------------------------------------- |
| `git:read`                           | Clone and fetch                                    |
| `git:write`                          | Push, except workflow files and forced pushes      |
| `git:write-workflows`                | Push changes to workflow files                     |
| `git:force-push`                     | Force-push                                         |
| `github:pull-request:create`         | Open pull requests                                 |
| `github:pull-request:get`            | Read pull requests                                 |
| `github:pull-request:update`         | Update pull requests                               |
| `github:pull-request:comment`        | Comment on pull requests                           |
| `github:issues:read`                 | Read issues                                        |
| `github:issues:create`               | Open issues                                        |
| `github:issues:update`               | Update issues                                      |
| `github:issues:comment`              | Comment on issues                                  |
| `github:labels:read`                 | Read labels                                        |
| `github:labels:write`                | Create labels and change the labels on issues      |
| `github:ci-status:read`              | Read check runs and commit statuses                |
| `github:repository:read`             | Read repository metadata                           |
| `github:repository-permissions:read` | Read a collaborator's permission on the repository |

### Inside the sandbox

- Use ordinary Git commands on the clone. When you push a new branch, name it: `git push origin my-branch:my-branch`.
- A new branch must start from the current tip of the default branch. If that has moved since the sandbox was created, fetch and rebase before you push.
- GitHub signs the commits you push, which changes their IDs, and shows them as verified.
- Call `https://api.github.com` without an `Authorization` header. A request for an action the sandbox doesn't have gets a `403`.

### Existing named sandboxes

A sandbox gets its GitHub access when it's created. `sandbox run --name <NAME>` runs in the sandbox with that name if one exists, so it can't give that sandbox new access. The CLI stops before it resumes the sandbox or runs your command. To run in the existing sandbox as it is, leave out the GitHub credentials. Otherwise, choose a new name. A request for only `npm` or `ai-gateway` doesn't stop the command.

### Which repository the CLI uses

The CLI reads the remotes from the repository's Git config file. It doesn't run Git.

- It uses `origin` when that is a github.com HTTPS or SSH URL.
- Without such an `origin`, it uses the other GitHub remotes, but only when they all name the same repository. It doesn't pick between different repositories.
- It doesn't apply `insteadOf` URL rewrites.
- It doesn't follow a `.git` file or an include that points to a network share, such as `\\host\share`.
- If the config includes other files, the CLI reads them. It finds no repository when one of them sets a remote, rewrites URLs, or includes another file, because Git would then use remotes the CLI hasn't read.

When the CLI finds no repository, the error says why. Pass `--credentials-github-repository` instead.

### Which GitHub account is used

If you don't pass `--credentials-github-act-as`, the Vercel API decides:

- For a logged-in user, it uses the GitHub account connected to that Vercel user. Creation fails if there isn't one.
- A caller that isn't a user, such as a project OIDC token, must pass `--credentials-github-act-as`.
- A request for `git:read` alone uses no account.

### Confirmation

Before it creates a sandbox with GitHub access, the CLI shows the request and asks:

```text
  Team            acme
  Project         web
  Repository      acme/web
  Actions         github:issues:read
                  github:issues:comment
                  github:pull-request:create
                  git:write
  GitHub account  your connected GitHub account

Create this sandbox? (y/N)
```

- The team and project appear as the request uses them: as you passed them, or as IDs when the CLI inferred them.
- Only `y` or `yes` approves. Any other answer cancels, and nothing is created.
- If the CLI filled in the repository or the actions and you don't approve, it prints the full command for you to edit and run. It leaves the command out when the team or project contains characters a shell could read as syntax.
- `--yes` (`-y`) skips the request and the questions.
- If nobody can answer, for example in CI, under an AI agent, or with input redirected, the CLI shows the request and stops. Pass `--yes` once a person has approved it.

### Project Bounds

Bounds are project-wide limits on the GitHub access a project's sandboxes can request. After you approve a request, the CLI reads the project's Bounds.

- If the project has Bounds, the API enforces them.
- If it has none, the CLI warns you and asks `Continue without project Bounds? (y/N)`. With `--yes`, it prints the warning and continues.
- If the CLI can't read the Bounds, it stops. It doesn't assume the project has none.

The CLI doesn't create or change Bounds.

### Credentials file

`--credentials-file <FILE>` reads the whole request as JSON, in the shape of the SDK's `credentials` option. Use it for a request the options can't express, such as several repositories. `-` reads stdin.

```json
{
  "npm": true,
  "aiGateway": true,
  "github": [
    {
      "repositories": ["acme/web", "acme/api"],
      "actions": ["git:write", "github:pull-request:create"],
      "actAs": "@octocat"
    },
    {
      "repositories": ["acme/docs"],
      "actions": ["github:issues:read"]
    }
  ]
}
```

- Each `github` entry grants its `actions` on its `repositories`.
- Actions use their full names. `actAs` is a numeric user ID as a string, or a username with an `@` prefix.
- The CLI rejects unknown keys. Its errors say where a problem is without printing the value.
- Nothing is cloned into the sandbox.
- You can't combine the file with `--credentials` or the `--credentials-github-*` options.

### Save a request and use it again

```sh
sandbox create --credentials=github --credentials-output=credentials.json
sandbox create --credentials-file=credentials.json
```

`--credentials-output <FILE>` writes the request of the sandbox it just created, in the format `--credentials-file` reads. The CLI checks the path before it creates the sandbox and doesn't overwrite an existing file. The file doesn't record the team, the project, or the repository to clone, so a sandbox created from it gets the same access and no clone.

### When the API refuses a request

The API decides whether to allow a request. If it refuses, the CLI prints the API's message and nothing is created. For two refusals, the CLI adds a hint:

- `Could not register Git credentials.` Check that the repository name is right and that the Vercel GitHub App is installed on it. If both are, try again later.
- `The project does not allow the requested Git credentials.` Check that the project's Bounds cover the repository and the actions, and that `--credentials-github-act-as` names a GitHub account you may act as.

### Exit codes

| Code  | Meaning                                                                            |
| ----- | ---------------------------------------------------------------------------------- |
| `0`   | The sandbox was created. `sandbox run` then exits with the code of your command.   |
| `1`   | The command failed. This includes an invalid option and a request the API refused. |
| `2`   | The request needs confirmation and nobody can give it.                             |
| `130` | You declined the request.                                                          |
