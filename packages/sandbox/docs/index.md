## `sandbox --help`

```
sandbox 5.4.1

▲ sandbox [options] <command>

For command help, run `sandbox <command> --help`

Commands:

    ls | list                                  List all sandboxes for the specified account and project.
    create         [agent]                     Create a sandbox in the specified account and project.
    sh                                         Create a sandbox and start an interactive shell
    fork           <source>                    Fork an existing sandbox into a new one. The fork starts from the source's latest snapshot (or a fresh copy of its image when it has none) and copies its config (cpu, timeout, network policy, tags, env vars, etc.); any flag passed here overrides the copied value. Changes made in a running source since its last snapshot are not included: run `sandbox snapshot --stop <source>` first to fork the current filesystem.
    config                                     View and update sandbox configuration
    cp | copy      <src> <dst>                 Copy files between your local filesystem and a remote sandbox
    cat | read     <name> <path>               Print a file from a sandbox to stdout.
    write          <name> <path>               Write stdin to a file in a sandbox, replacing it if it exists.
    exec           <name> <command> [...args]  Execute a command in an existing sandbox
    ssh | connect  <name>                      Start an interactive shell in an existing sandbox
    stop           <name> [...name]            Stop the current session of one or more sandboxes
    extend         <name> <num UNIT>           Add time to a running session without changing its default timeout
    commands                                   Inspect and control commands in a running sandbox session
    domain         <name> <port>               Print the public domain for a port in a running sandbox
    users                                      Create users and run commands as a user
    groups                                     Create shared groups and manage membership
    rm | remove    <name> [...name]            Permanently remove one or more sandboxes
    run            <command> [...args]         Create and run a command in a sandbox
    snapshot       <name>                      Take a snapshot of the filesystem of a sandbox
    snapshots                                  Manage sandbox snapshots
    sessions                                   Manage sandbox sessions
    drives                                     Manage sandbox drives (deprecated, use the `vercel drives` CLI)
    telemetry                                  Manage telemetry collection status
    login                                      Log in to the Sandbox CLI
    logout                                     Log out of the Sandbox CLI

Examples:

– Start a coding agent in a sandbox

  $ sandbox create opencode

– Create a sandbox on a Secure Compute network (requires an Enterprise plan)

  $ sandbox create --network-id your_network_id_here

– Create a sandbox and start a shell

  $ sandbox sh

– Run a command in a new sandbox

  $ sandbox run -- node -e "console.log('hello')"

– Execute command in an existing sandbox

  $ sandbox exec <name> -- npm test

– Read and write files in an existing sandbox

  $ sandbox read <name> /vercel/sandbox/package.json
```

## `sandbox list`

```
list

▲ sandbox list [options]

List all sandboxes for the specified account and project.

Flags:

    --all, -a   Show all sandboxes (default shows just running) [optional]
    --help, -h  show help [optional]

Options:

    --name-prefix <str>   Filter sandboxes by name prefix [optional]
    --sort-by <value>     Sort sandboxes by field. Options: createdAt (default), name, statusUpdatedAt [optional]
    --sort-order <value>  Sort order. Options: asc, desc (default) [optional]
    --tag <key=value>     Filter sandboxes by tag. Format: "key=value"
    --limit <number>      Maximum number of sandboxes per page (default 50). [optional]
    --cursor <str>        Pagination cursor from a previous 'More results' hint. [optional]

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]
```

## `sandbox run`

```
run

▲ sandbox run [options]

Create and run a command in a sandbox

Options:

    --name <str>                                       A user-chosen name for the sandbox. It must be unique per project. [optional]
    --image <str>                                      A Vercel Container Registry (VCR) image name and optional tag or sha to start the sandbox from (e.g. my-repo, my-repo:v1). [optional]
    --architecture <ARCHITECTURE>                      CPU architecture of the sandbox: amd64 or arm64. [optional]
    --timeout <num UNIT>                               The maximum duration a sandbox can run for. Example: 5m, 30m [default: 5 minutes]
    --vcpus <COUNT>                                    Number of vCPUs to allocate (each vCPU includes 2048 MB of memory) [optional]
    --publish-port <PORT>, -p=<PORT>                   Publish sandbox port(s) to DOMAIN.vercel.run
    --snapshot, -s <snapshot_id>                       Start the sandbox from a snapshot ID [optional]
    --env <key=value>, -e=<key=value>                  Environment variables to set for the command
    --tag <key=value>, -t=<key=value>                  Key-value tags to associate with the sandbox (e.g. --tag env=staging)
    --mount <drive:path[:mode[=name]]>                 Attach a drive to the sandbox. Use "drive:/path[:snapshot|read-write]" or "drive:/path:snapshot=name".
    --region <REGION>                                  Region to create the sandbox in (defaults to iad1; any Vercel region is supported, e.g. sfo1, fra1, hnd1, syd1) [optional]
    --failover-regions <REGION,...|none>               Comma-separated regions the sandbox can fail over to (e.g. --failover-regions sfo1,fra1). Must not include the sandbox region. Pass "none" for no failover regions, overriding the project default. [optional]
    --network-id <NETWORK_ID>                          Secure Compute network ID from your team's Settings > Networking (requires an Enterprise plan) [optional]
    --credentials <PROVIDER,...>                       Comma-separated Vercel managed credentials to inject into the sandbox network policy. npm lets the sandbox install your team's private packages. ai-gateway lets it call Vercel AI Gateway as the sandbox's project. github (experimental) lets it use Git and the GitHub API on the repository of the current directory, which is cloned into the sandbox; the --credentials-github-* options change the repository, the actions, or the account. [optional]
    --credentials-github-repository <REPOSITORY>       With --credentials=github: the GitHub repository, as OWNER/REPOSITORY, to clone into the sandbox and give it Git and GitHub API access to, with Vercel managed credentials and no GitHub token inside the sandbox. Defaults to the repository of the current directory. Without --credentials-github-actions, the sandbox may: github:issues:read, github:issues:comment, github:pull-request:create, git:write. (experimental) [optional]
    --credentials-github-actions <ACTION,...>          With --credentials=github: comma-separated actions the sandbox may perform on the repository. They replace the default actions, including Git access. A GitHub API action can be written without github:, so issues:read means github:issues:read. Supported: git:read, git:write, git:write-workflows, git:force-push, github:pull-request:create, github:pull-request:get, github:pull-request:update, github:pull-request:comment, github:issues:read, github:issues:create, github:issues:update, github:issues:comment, github:labels:read, github:labels:write, github:ci-status:read, github:repository:read, github:repository-permissions:read. (experimental) [optional]
    --credentials-github-act-as <USER>                 With --credentials=github: the GitHub username or numeric user ID the sandbox acts as, which also authors its commits. Defaults to the GitHub account connected to your Vercel account. (experimental) [optional]
    --credentials-file <FILE>                          Read the whole credentials request from a JSON file (use - for stdin). Use it for requests the other options cannot express, such as several repositories. Nothing is cloned into the sandbox. Cannot be combined with the other credentials options. (experimental)
    The file holds the SDK's credentials option as JSON. Keys marked ? are optional; unknown keys are rejected.
      credentials = { "npm"?: true, "aiGateway"?: true, "github"?: [grant, ...] }
      grant       = { "repositories"?: ["<OWNER/REPOSITORY>", ...], "actions": ["<action>", ...],
                      "actAs"?: "<GitHub username>" | "<numeric GitHub user ID>" }
    Each grant gives its actions on its repositories. Actions use their full names, as listed for --credentials-github-actions.
    In the SDK, "repositories" defaults to the repository identified in source.url.
    With --credentials-file, list repositories explicitly because the CLI does not set source.url.
    Example: {"github":[{"repositories":["acme/web"],"actions":["git:write","github:pull-request:create"],"actAs":"octocat"}]} [optional]
    --snapshot-expiration <DURATION|none>              Default snapshot expiration. Use "none" or 0 for no expiration. Example: 7d, 30d [optional]
    --keep-last-snapshots <COUNT>                      Keep only the N most recent snapshots of this sandbox (1-10). [optional]
    --keep-last-snapshots-for <DURATION|none>          Expiration applied to kept snapshots. Use "none" or 0 for no expiration. Example: 7d, 30d [optional]
    --delete-evicted-snapshots <true|false>            When "true" (the default), evicted snapshots are deleted immediately; when "false", they keep the default expiration. [optional]
    --network-policy <MODE>                            Network policy mode: "allow-all" or "deny-all"
      - allow-all: sandbox can access any website/domain
      - deny-all: sandbox has no network access
    Omit this option and use --allowed-domain / --allowed-cidr / --denied-cidr / --request-header / --request-header-from-env / --network-policy-file for custom policies. [optional]
    --allowed-domain <str>                             Domain to allow traffic to (creates a custom network policy). Supports "*" for wildcards for a segment (e.g. '*.vercel.com', 'www.*.com'). If used as the first segment, will match any subdomain.
    --allowed-cidr <str>                               CIDR to allow traffic to (creates a custom network policy). Takes precedence over 'allowed-domain'.
    --denied-cidr <str>                                CIDR to deny traffic to (creates a custom network policy). Takes precedence over allowed domains/CIDRs.
    --request-header <domain:header=value>             Set an HTTP request header on outbound requests to a domain (creates a custom network policy). Format "domain:header=value". The value is everything after the "=", so it may contain ":" and "=". The value appears in the command line, where other processes on the machine can read it, so use --request-header-from-env for a secret. The domain is allowed implicitly. Add --allowed-domain '*' to keep every other domain allowed. Supports the same wildcards as --allowed-domain.
    --request-header-from-env <domain:header=ENV_VAR>  Like --request-header, but read the value from an environment variable, so a secret stays out of the command line. Format "domain:header=ENV_VAR".
    --network-policy-file <FILE>                       Read the whole network policy from a JSON file (use - for stdin). Use it for rules the other flags cannot express, such as a header limited to some HTTP methods. Reading the file or stdin keeps secrets out of the command line. Cannot be combined with the other network policy flags.
    The file holds the SDK's NetworkPolicy as JSON. Keys marked ? are optional; unknown keys are rejected.
      policy  = "allow-all" | "deny-all"
              | { "allow"?: ["<domain>", ...] | { "<domain>": [rule, ...] },
                  "subnets"?: { "allow"?: ["<CIDR>", ...], "deny"?: ["<CIDR>", ...] } }
      rule    = { "match"?: match, plus exactly one action:
                  "transform": [{ "headers"?: { "<name>": "<value>" } }]
                  "forwardURL": "https://<proxy>"
                  "response": { "statusCode": 200-599, "headers"?: { "<name>": "<value>" },
                                "body"?: "<text>", "contentType"?: "<type>" } }
      match   = { "path"?: matcher, "method"?: ["GET", ...],
                  "queryString"?: [pair, ...], "headers"?: [pair, ...] }
      matcher = { "exact": "<s>" } | { "startsWith": "<s>" } | { "regex": "<RE2>" }
      pair    = { "key"?: matcher, "value"?: matcher }
    A domain may use "*" wildcards like --allowed-domain. An empty rule list allows the domain with no rules. Rules on a domain run in order and the first match wins; a rule without "match" matches every request. Methods in one list are ORed; query-string and header pairs are ANDed.
    Example: {"allow":{"*":[],"registry.npmjs.org":[{"match":{"method":["GET","HEAD"]},"transform":[{"headers":{"authorization":"Bearer ..."}}]}]}} [optional]
    --workdir, -w <str>                                The working directory to run the command in [optional]

Flags:

    --non-persistent     Disable automatic restore of the filesystem between sessions. [optional]
    --silent             Don't write sandbox name to stdout [optional]
    --connect            Start an interactive shell session after creating the sandbox [optional]
    --sudo               Give extended privileges to the command. [optional]
    --quiet              Do not print the sandbox creation summary or echo the command. [optional]
    --interactive, -i    Run the command in a secure interactive shell [optional]
    --no-extend-timeout  Do not extend the sandbox timeout while running an interactive command. Only affects interactive executions. [optional]
    --tty, -t            Allocate a tty for an interactive command. This is a no-op. [optional]
    --rm                 Automatically remove the sandbox when the command exits. [optional]
    --stop               Stop the sandbox when the command exits. [optional]
    --help, -h           show help [optional]

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Arguments:

    <command>  The executable to invoke
    [...args]  arguments to pass to the command
```

## `sandbox create`

```
create

▲ sandbox create [options]

Create a sandbox in the specified account and project.

Options:

    --name <str>                                       A user-chosen name for the sandbox. It must be unique per project. [optional]
    --image <str>                                      A Vercel Container Registry (VCR) image name and optional tag or sha to start the sandbox from (e.g. my-repo, my-repo:v1). [optional]
    --architecture <ARCHITECTURE>                      CPU architecture of the sandbox: amd64 or arm64. [optional]
    --timeout <num UNIT>                               The maximum duration a sandbox can run for. Example: 5m, 30m [default: 5 minutes]
    --vcpus <COUNT>                                    Number of vCPUs to allocate (each vCPU includes 2048 MB of memory) [optional]
    --publish-port <PORT>, -p=<PORT>                   Publish sandbox port(s) to DOMAIN.vercel.run
    --snapshot, -s <snapshot_id>                       Start the sandbox from a snapshot ID [optional]
    --env <key=value>, -e=<key=value>                  Default environment variables for sandbox commands
    --tag <key=value>, -t=<key=value>                  Key-value tags to associate with the sandbox (e.g. --tag env=staging)
    --mount <drive:path[:mode[=name]]>                 Attach a drive to the sandbox. Use "drive:/path[:snapshot|read-write]" or "drive:/path:snapshot=name".
    --region <REGION>                                  Region to create the sandbox in (defaults to iad1; any Vercel region is supported, e.g. sfo1, fra1, hnd1, syd1) [optional]
    --failover-regions <REGION,...|none>               Comma-separated regions the sandbox can fail over to (e.g. --failover-regions sfo1,fra1). Must not include the sandbox region. Pass "none" for no failover regions, overriding the project default. [optional]
    --network-id <NETWORK_ID>                          Secure Compute network ID from your team's Settings > Networking (requires an Enterprise plan) [optional]
    --credentials <PROVIDER,...>                       Comma-separated Vercel managed credentials to inject into the sandbox network policy. npm lets the sandbox install your team's private packages. ai-gateway lets it call Vercel AI Gateway as the sandbox's project. github (experimental) lets it use Git and the GitHub API on the repository of the current directory, which is cloned into the sandbox; the --credentials-github-* options change the repository, the actions, or the account. [optional]
    --credentials-github-repository <REPOSITORY>       With --credentials=github: the GitHub repository, as OWNER/REPOSITORY, to clone into the sandbox and give it Git and GitHub API access to, with Vercel managed credentials and no GitHub token inside the sandbox. Defaults to the repository of the current directory. Without --credentials-github-actions, the sandbox may: github:issues:read, github:issues:comment, github:pull-request:create, git:write. (experimental) [optional]
    --credentials-github-actions <ACTION,...>          With --credentials=github: comma-separated actions the sandbox may perform on the repository. They replace the default actions, including Git access. A GitHub API action can be written without github:, so issues:read means github:issues:read. Supported: git:read, git:write, git:write-workflows, git:force-push, github:pull-request:create, github:pull-request:get, github:pull-request:update, github:pull-request:comment, github:issues:read, github:issues:create, github:issues:update, github:issues:comment, github:labels:read, github:labels:write, github:ci-status:read, github:repository:read, github:repository-permissions:read. (experimental) [optional]
    --credentials-github-act-as <USER>                 With --credentials=github: the GitHub username or numeric user ID the sandbox acts as, which also authors its commits. Defaults to the GitHub account connected to your Vercel account. (experimental) [optional]
    --credentials-file <FILE>                          Read the whole credentials request from a JSON file (use - for stdin). Use it for requests the other options cannot express, such as several repositories. Nothing is cloned into the sandbox. Cannot be combined with the other credentials options. (experimental)
    The file holds the SDK's credentials option as JSON. Keys marked ? are optional; unknown keys are rejected.
      credentials = { "npm"?: true, "aiGateway"?: true, "github"?: [grant, ...] }
      grant       = { "repositories"?: ["<OWNER/REPOSITORY>", ...], "actions": ["<action>", ...],
                      "actAs"?: "<GitHub username>" | "<numeric GitHub user ID>" }
    Each grant gives its actions on its repositories. Actions use their full names, as listed for --credentials-github-actions.
    In the SDK, "repositories" defaults to the repository identified in source.url.
    With --credentials-file, list repositories explicitly because the CLI does not set source.url.
    Example: {"github":[{"repositories":["acme/web"],"actions":["git:write","github:pull-request:create"],"actAs":"octocat"}]} [optional]
    --snapshot-expiration <DURATION|none>              Default snapshot expiration. Use "none" or 0 for no expiration. Example: 7d, 30d [optional]
    --keep-last-snapshots <COUNT>                      Keep only the N most recent snapshots of this sandbox (1-10). [optional]
    --keep-last-snapshots-for <DURATION|none>          Expiration applied to kept snapshots. Use "none" or 0 for no expiration. Example: 7d, 30d [optional]
    --delete-evicted-snapshots <true|false>            When "true" (the default), evicted snapshots are deleted immediately; when "false", they keep the default expiration. [optional]
    --network-policy <MODE>                            Network policy mode: "allow-all" or "deny-all"
      - allow-all: sandbox can access any website/domain
      - deny-all: sandbox has no network access
    Omit this option and use --allowed-domain / --allowed-cidr / --denied-cidr / --request-header / --request-header-from-env / --network-policy-file for custom policies. [optional]
    --allowed-domain <str>                             Domain to allow traffic to (creates a custom network policy). Supports "*" for wildcards for a segment (e.g. '*.vercel.com', 'www.*.com'). If used as the first segment, will match any subdomain.
    --allowed-cidr <str>                               CIDR to allow traffic to (creates a custom network policy). Takes precedence over 'allowed-domain'.
    --denied-cidr <str>                                CIDR to deny traffic to (creates a custom network policy). Takes precedence over allowed domains/CIDRs.
    --request-header <domain:header=value>             Set an HTTP request header on outbound requests to a domain (creates a custom network policy). Format "domain:header=value". The value is everything after the "=", so it may contain ":" and "=". The value appears in the command line, where other processes on the machine can read it, so use --request-header-from-env for a secret. The domain is allowed implicitly. Add --allowed-domain '*' to keep every other domain allowed. Supports the same wildcards as --allowed-domain.
    --request-header-from-env <domain:header=ENV_VAR>  Like --request-header, but read the value from an environment variable, so a secret stays out of the command line. Format "domain:header=ENV_VAR".
    --network-policy-file <FILE>                       Read the whole network policy from a JSON file (use - for stdin). Use it for rules the other flags cannot express, such as a header limited to some HTTP methods. Reading the file or stdin keeps secrets out of the command line. Cannot be combined with the other network policy flags.
    The file holds the SDK's NetworkPolicy as JSON. Keys marked ? are optional; unknown keys are rejected.
      policy  = "allow-all" | "deny-all"
              | { "allow"?: ["<domain>", ...] | { "<domain>": [rule, ...] },
                  "subnets"?: { "allow"?: ["<CIDR>", ...], "deny"?: ["<CIDR>", ...] } }
      rule    = { "match"?: match, plus exactly one action:
                  "transform": [{ "headers"?: { "<name>": "<value>" } }]
                  "forwardURL": "https://<proxy>"
                  "response": { "statusCode": 200-599, "headers"?: { "<name>": "<value>" },
                                "body"?: "<text>", "contentType"?: "<type>" } }
      match   = { "path"?: matcher, "method"?: ["GET", ...],
                  "queryString"?: [pair, ...], "headers"?: [pair, ...] }
      matcher = { "exact": "<s>" } | { "startsWith": "<s>" } | { "regex": "<RE2>" }
      pair    = { "key"?: matcher, "value"?: matcher }
    A domain may use "*" wildcards like --allowed-domain. An empty rule list allows the domain with no rules. Rules on a domain run in order and the first match wins; a rule without "match" matches every request. Methods in one list are ORed; query-string and header pairs are ANDed.
    Example: {"allow":{"*":[],"registry.npmjs.org":[{"match":{"method":["GET","HEAD"]},"transform":[{"headers":{"authorization":"Bearer ..."}}]}]}} [optional]
    --channel <CHANNEL>                                Choose the fx release channel: stable (default), latest (same as stable), or dev. [optional]

Flags:

    --non-persistent  Disable automatic restore of the filesystem between sessions. [optional]
    --silent          Don't write sandbox name to stdout [optional]
    --connect         Start an interactive shell session after creating the sandbox [optional]
    --help, -h        show help [optional]

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Arguments:

    [agent]  Open a coding agent in a new sandbox (opencode, claude, pi, codex, fx) [optional]

Examples:

– Create a sandbox and open OpenCode

  $ sandbox create opencode

– Create a sandbox on a Secure Compute network (requires an Enterprise plan)

  $ sandbox create --network-id your_network_id_here

– Create and connect to a sandbox without a network access

  $ sandbox run --network-policy=none --connect

– Create a sandbox that can install your team's private npm packages

  $ sandbox create --credentials=npm

– Create a sandbox and open fx with AI Gateway credentials

  $ sandbox create --credentials=ai-gateway fx

– Create a sandbox that clones the GitHub repository of the current directory and can open pull requests on it

  $ sandbox create --credentials=github

– Create a sandbox with access to a GitHub repository and actions that you choose

  $ sandbox create --credentials=github --credentials-github-repository=acme/web --credentials-github-actions=git:read,issues:read
```

## `sandbox sh`

```
sh

▲ sandbox sh [options]

Create a sandbox and start an interactive shell

Options:

    --name <str>                                       A user-chosen name for the sandbox. It must be unique per project. [optional]
    --image <str>                                      A Vercel Container Registry (VCR) image name and optional tag or sha to start the sandbox from (e.g. my-repo, my-repo:v1). [optional]
    --architecture <ARCHITECTURE>                      CPU architecture of the sandbox: amd64 or arm64. [optional]
    --timeout <num UNIT>                               The maximum duration a sandbox can run for. Example: 5m, 30m [default: 5 minutes]
    --vcpus <COUNT>                                    Number of vCPUs to allocate (each vCPU includes 2048 MB of memory) [optional]
    --publish-port <PORT>, -p=<PORT>                   Publish sandbox port(s) to DOMAIN.vercel.run
    --snapshot, -s <snapshot_id>                       Start the sandbox from a snapshot ID [optional]
    --env <key=value>, -e=<key=value>                  Default environment variables for sandbox commands
    --tag <key=value>, -t=<key=value>                  Key-value tags to associate with the sandbox (e.g. --tag env=staging)
    --mount <drive:path[:mode[=name]]>                 Attach a drive to the sandbox. Use "drive:/path[:snapshot|read-write]" or "drive:/path:snapshot=name".
    --region <REGION>                                  Region to create the sandbox in (defaults to iad1; any Vercel region is supported, e.g. sfo1, fra1, hnd1, syd1) [optional]
    --failover-regions <REGION,...|none>               Comma-separated regions the sandbox can fail over to (e.g. --failover-regions sfo1,fra1). Must not include the sandbox region. Pass "none" for no failover regions, overriding the project default. [optional]
    --network-id <NETWORK_ID>                          Secure Compute network ID from your team's Settings > Networking (requires an Enterprise plan) [optional]
    --credentials <PROVIDER,...>                       Comma-separated Vercel managed credentials to inject into the sandbox network policy. npm lets the sandbox install your team's private packages. ai-gateway lets it call Vercel AI Gateway as the sandbox's project. github (experimental) lets it use Git and the GitHub API on the repository of the current directory, which is cloned into the sandbox; the --credentials-github-* options change the repository, the actions, or the account. [optional]
    --credentials-github-repository <REPOSITORY>       With --credentials=github: the GitHub repository, as OWNER/REPOSITORY, to clone into the sandbox and give it Git and GitHub API access to, with Vercel managed credentials and no GitHub token inside the sandbox. Defaults to the repository of the current directory. Without --credentials-github-actions, the sandbox may: github:issues:read, github:issues:comment, github:pull-request:create, git:write. (experimental) [optional]
    --credentials-github-actions <ACTION,...>          With --credentials=github: comma-separated actions the sandbox may perform on the repository. They replace the default actions, including Git access. A GitHub API action can be written without github:, so issues:read means github:issues:read. Supported: git:read, git:write, git:write-workflows, git:force-push, github:pull-request:create, github:pull-request:get, github:pull-request:update, github:pull-request:comment, github:issues:read, github:issues:create, github:issues:update, github:issues:comment, github:labels:read, github:labels:write, github:ci-status:read, github:repository:read, github:repository-permissions:read. (experimental) [optional]
    --credentials-github-act-as <USER>                 With --credentials=github: the GitHub username or numeric user ID the sandbox acts as, which also authors its commits. Defaults to the GitHub account connected to your Vercel account. (experimental) [optional]
    --credentials-file <FILE>                          Read the whole credentials request from a JSON file (use - for stdin). Use it for requests the other options cannot express, such as several repositories. Nothing is cloned into the sandbox. Cannot be combined with the other credentials options. (experimental)
    The file holds the SDK's credentials option as JSON. Keys marked ? are optional; unknown keys are rejected.
      credentials = { "npm"?: true, "aiGateway"?: true, "github"?: [grant, ...] }
      grant       = { "repositories"?: ["<OWNER/REPOSITORY>", ...], "actions": ["<action>", ...],
                      "actAs"?: "<GitHub username>" | "<numeric GitHub user ID>" }
    Each grant gives its actions on its repositories. Actions use their full names, as listed for --credentials-github-actions.
    In the SDK, "repositories" defaults to the repository identified in source.url.
    With --credentials-file, list repositories explicitly because the CLI does not set source.url.
    Example: {"github":[{"repositories":["acme/web"],"actions":["git:write","github:pull-request:create"],"actAs":"octocat"}]} [optional]
    --snapshot-expiration <DURATION|none>              Default snapshot expiration. Use "none" or 0 for no expiration. Example: 7d, 30d [optional]
    --keep-last-snapshots <COUNT>                      Keep only the N most recent snapshots of this sandbox (1-10). [optional]
    --keep-last-snapshots-for <DURATION|none>          Expiration applied to kept snapshots. Use "none" or 0 for no expiration. Example: 7d, 30d [optional]
    --delete-evicted-snapshots <true|false>            When "true" (the default), evicted snapshots are deleted immediately; when "false", they keep the default expiration. [optional]
    --network-policy <MODE>                            Network policy mode: "allow-all" or "deny-all"
      - allow-all: sandbox can access any website/domain
      - deny-all: sandbox has no network access
    Omit this option and use --allowed-domain / --allowed-cidr / --denied-cidr / --request-header / --request-header-from-env / --network-policy-file for custom policies. [optional]
    --allowed-domain <str>                             Domain to allow traffic to (creates a custom network policy). Supports "*" for wildcards for a segment (e.g. '*.vercel.com', 'www.*.com'). If used as the first segment, will match any subdomain.
    --allowed-cidr <str>                               CIDR to allow traffic to (creates a custom network policy). Takes precedence over 'allowed-domain'.
    --denied-cidr <str>                                CIDR to deny traffic to (creates a custom network policy). Takes precedence over allowed domains/CIDRs.
    --request-header <domain:header=value>             Set an HTTP request header on outbound requests to a domain (creates a custom network policy). Format "domain:header=value". The value is everything after the "=", so it may contain ":" and "=". The value appears in the command line, where other processes on the machine can read it, so use --request-header-from-env for a secret. The domain is allowed implicitly. Add --allowed-domain '*' to keep every other domain allowed. Supports the same wildcards as --allowed-domain.
    --request-header-from-env <domain:header=ENV_VAR>  Like --request-header, but read the value from an environment variable, so a secret stays out of the command line. Format "domain:header=ENV_VAR".
    --network-policy-file <FILE>                       Read the whole network policy from a JSON file (use - for stdin). Use it for rules the other flags cannot express, such as a header limited to some HTTP methods. Reading the file or stdin keeps secrets out of the command line. Cannot be combined with the other network policy flags.
    The file holds the SDK's NetworkPolicy as JSON. Keys marked ? are optional; unknown keys are rejected.
      policy  = "allow-all" | "deny-all"
              | { "allow"?: ["<domain>", ...] | { "<domain>": [rule, ...] },
                  "subnets"?: { "allow"?: ["<CIDR>", ...], "deny"?: ["<CIDR>", ...] } }
      rule    = { "match"?: match, plus exactly one action:
                  "transform": [{ "headers"?: { "<name>": "<value>" } }]
                  "forwardURL": "https://<proxy>"
                  "response": { "statusCode": 200-599, "headers"?: { "<name>": "<value>" },
                                "body"?: "<text>", "contentType"?: "<type>" } }
      match   = { "path"?: matcher, "method"?: ["GET", ...],
                  "queryString"?: [pair, ...], "headers"?: [pair, ...] }
      matcher = { "exact": "<s>" } | { "startsWith": "<s>" } | { "regex": "<RE2>" }
      pair    = { "key"?: matcher, "value"?: matcher }
    A domain may use "*" wildcards like --allowed-domain. An empty rule list allows the domain with no rules. Rules on a domain run in order and the first match wins; a rule without "match" matches every request. Methods in one list are ORed; query-string and header pairs are ANDed.
    Example: {"allow":{"*":[],"registry.npmjs.org":[{"match":{"method":["GET","HEAD"]},"transform":[{"headers":{"authorization":"Bearer ..."}}]}]}} [optional]

Flags:

    --non-persistent  Disable automatic restore of the filesystem between sessions. [optional]
    --silent          Don't write sandbox name to stdout [optional]
    --rm              Automatically remove the sandbox when the shell exits. [optional]
    --help, -h        show help [optional]

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]
```

## `sandbox fork`

```
fork

▲ sandbox fork [options]

Fork an existing sandbox into a new one. The fork starts from the source's latest snapshot (or a fresh copy of its image when it has none) and copies its config (cpu, timeout, network policy, tags, env vars, etc.); any flag passed here overrides the copied value. Changes made in a running source since its last snapshot are not included: run `sandbox snapshot --stop <source>` first to fork the current filesystem.

Arguments:

    <source>  Name of the source sandbox to fork from.

Options:

    --name <str>                                       A user-chosen name for the forked sandbox. Must be unique per project. [optional]
    --timeout <num UNIT>                               Override the maximum sandbox duration (inherited from source if omitted). Example: 5m, 30m [optional]
    --vcpus <COUNT>                                    Number of vCPUs to allocate (each vCPU includes 2048 MB of memory) [optional]
    --publish-port <PORT>, -p=<PORT>                   Publish sandbox port(s) to DOMAIN.vercel.run
    --env <key=value>, -e=<key=value>                  Environment variables to set on the fork. When provided, fully replaces the env vars copied from the source (no per-key merge).
    --tag <key=value>, -t=<key=value>                  Key-value tags to associate with the fork. When provided, fully replaces the tags copied from the source (no per-key merge).
    --region <REGION>                                  Region to create the sandbox in (defaults to iad1; any Vercel region is supported, e.g. sfo1, fra1, hnd1, syd1) [optional]
    --failover-regions <REGION,...|none>               Comma-separated regions the sandbox can fail over to (e.g. --failover-regions sfo1,fra1). Must not include the sandbox region. Pass "none" for no failover regions, overriding the project default. [optional]
    --network-id <NETWORK_ID>                          Secure Compute network ID from your team's Settings > Networking (requires an Enterprise plan) [optional]
    --snapshot-expiration <DURATION|none>              Default snapshot expiration. Use "none" or 0 for no expiration. Example: 7d, 30d [optional]
    --keep-last-snapshots <COUNT>                      Keep only the N most recent snapshots of this sandbox (1-10). [optional]
    --keep-last-snapshots-for <DURATION|none>          Expiration applied to kept snapshots. Use "none" or 0 for no expiration. Example: 7d, 30d [optional]
    --delete-evicted-snapshots <true|false>            When "true" (the default), evicted snapshots are deleted immediately; when "false", they keep the default expiration. [optional]
    --network-policy <MODE>                            Network policy mode: "allow-all" or "deny-all"
      - allow-all: sandbox can access any website/domain
      - deny-all: sandbox has no network access
    Omit this option and use --allowed-domain / --allowed-cidr / --denied-cidr / --request-header / --request-header-from-env / --network-policy-file for custom policies. [optional]
    --allowed-domain <str>                             Domain to allow traffic to (creates a custom network policy). Supports "*" for wildcards for a segment (e.g. '*.vercel.com', 'www.*.com'). If used as the first segment, will match any subdomain.
    --allowed-cidr <str>                               CIDR to allow traffic to (creates a custom network policy). Takes precedence over 'allowed-domain'.
    --denied-cidr <str>                                CIDR to deny traffic to (creates a custom network policy). Takes precedence over allowed domains/CIDRs.
    --request-header <domain:header=value>             Set an HTTP request header on outbound requests to a domain (creates a custom network policy). Format "domain:header=value". The value is everything after the "=", so it may contain ":" and "=". The value appears in the command line, where other processes on the machine can read it, so use --request-header-from-env for a secret. The domain is allowed implicitly. Add --allowed-domain '*' to keep every other domain allowed. Supports the same wildcards as --allowed-domain.
    --request-header-from-env <domain:header=ENV_VAR>  Like --request-header, but read the value from an environment variable, so a secret stays out of the command line. Format "domain:header=ENV_VAR".
    --network-policy-file <FILE>                       Read the whole network policy from a JSON file (use - for stdin). Use it for rules the other flags cannot express, such as a header limited to some HTTP methods. Reading the file or stdin keeps secrets out of the command line. Cannot be combined with the other network policy flags.
    The file holds the SDK's NetworkPolicy as JSON. Keys marked ? are optional; unknown keys are rejected.
      policy  = "allow-all" | "deny-all"
              | { "allow"?: ["<domain>", ...] | { "<domain>": [rule, ...] },
                  "subnets"?: { "allow"?: ["<CIDR>", ...], "deny"?: ["<CIDR>", ...] } }
      rule    = { "match"?: match, plus exactly one action:
                  "transform": [{ "headers"?: { "<name>": "<value>" } }]
                  "forwardURL": "https://<proxy>"
                  "response": { "statusCode": 200-599, "headers"?: { "<name>": "<value>" },
                                "body"?: "<text>", "contentType"?: "<type>" } }
      match   = { "path"?: matcher, "method"?: ["GET", ...],
                  "queryString"?: [pair, ...], "headers"?: [pair, ...] }
      matcher = { "exact": "<s>" } | { "startsWith": "<s>" } | { "regex": "<RE2>" }
      pair    = { "key"?: matcher, "value"?: matcher }
    A domain may use "*" wildcards like --allowed-domain. An empty rule list allows the domain with no rules. Rules on a domain run in order and the first match wins; a rule without "match" matches every request. Methods in one list are ORed; query-string and header pairs are ANDed.
    Example: {"allow":{"*":[],"registry.npmjs.org":[{"match":{"method":["GET","HEAD"]},"transform":[{"headers":{"authorization":"Bearer ..."}}]}]}} [optional]

Flags:

    --non-persistent  Disable automatic restore of the filesystem between sessions. [optional]
    --silent          Don't write sandbox name to stdout [optional]
    --connect         Start an interactive shell session after creating the forked sandbox [optional]
    --help, -h        show help [optional]

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Examples:

– Fork a sandbox with all config copied from the source

  $ sandbox fork my-source

– Fork with a specific name and overridden vcpus

  $ sandbox fork my-source --name my-forked-sandbox --vcpus 4
```

## `sandbox exec`

```
exec

▲ sandbox exec [options]

Execute a command in an existing sandbox

Arguments:

    <name>     The name of the sandbox
    <command>  The executable to invoke
    [...args]  arguments to pass to the command

Flags:

    --sudo               Give extended privileges to the command. [optional]
    --quiet              Do not echo the command to stderr. [optional]
    --interactive, -i    Run the command in a secure interactive shell [optional]
    --no-extend-timeout  Do not extend the sandbox timeout while running an interactive command. Only affects interactive executions. [optional]
    --detach             Start the command and print its ID without waiting for it to finish. [optional]
    --stdin              Forward local stdin, or keep detached stdin open for later writes. [optional]
    --tty, -t            Allocate a tty for an interactive command. This is a no-op. [optional]
    --help, -h           show help [optional]

Options:

    --workdir, -w <str>                The working directory to run the command in [optional]
    --env <key=value>, -e=<key=value>  Environment variables to set for the command
    --timeout <num UNIT>               Maximum duration to wait for the command (e.g. 30s, 5m). On expiry the process is killed with SIGKILL. Cannot be combined with --interactive. [optional]

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]
```

## `sandbox stop`

```
stop

▲ sandbox stop [options]

Stop the current session of one or more sandboxes

Arguments:

    <name>     A sandbox name to stop
    [...name]  More sandboxes to stop

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox extend`

```
extend

▲ sandbox extend [options]

Add time to a running session without changing its default timeout

Arguments:

    <name>      Sandbox name with a running session
    <num UNIT>  Time to add, for example 5m or 1h

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]

Examples:

– Add 30 minutes

  $ sandbox extend my-sandbox 30m
```

## `sandbox commands`

```
sandbox commands

▲ sandbox commands [options] <command>

For command help, run `sandbox commands <command> --help`

Commands:

    get          <name> <command-id>  Show the status of a command in the current session
    logs         <name> <command-id>  Stream a command's stdout and stderr
    wait         <name> <command-id>  Wait for a command to finish and return its exit code
    kill         <name> <command-id>  Stop a running command without stopping its sandbox
    write        <name> <command-id>  Write piped bytes to a command started with --detach --stdin. Wait for each write to finish before starting another, including from other CLI processes.
    close-stdin  <name> <command-id>  Send EOF to a command started with --detach --stdin
    output       <name> <command-id>  Wait for a command to finish, then print its text output (not binary-safe). Use sandbox commands logs to stream output while it runs.
```

## `sandbox commands get`

```
get

▲ sandbox commands get [options]

Show the status of a command in the current session

Arguments:

    <name>        Sandbox with a running session
    <command-id>  ID returned by sandbox exec --detach

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox commands logs`

```
logs

▲ sandbox commands logs [options]

Stream a command's stdout and stderr

Arguments:

    <name>        Sandbox with a running session
    <command-id>  ID returned by sandbox exec --detach

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox commands wait`

```
wait

▲ sandbox commands wait [options]

Wait for a command to finish and return its exit code

Arguments:

    <name>        Sandbox with a running session
    <command-id>  ID returned by sandbox exec --detach

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox commands kill`

```
kill

▲ sandbox commands kill [options]

Stop a running command without stopping its sandbox

Arguments:

    <name>        Sandbox with a running session
    <command-id>  ID returned by sandbox exec --detach

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Options:

    --signal <value>  Signal to send (default SIGTERM) [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox commands write`

```
write

▲ sandbox commands write [options]

Write piped bytes to a command started with --detach --stdin. Wait for each write to finish before starting another, including from other CLI processes.

Arguments:

    <name>        Sandbox with a running session
    <command-id>  ID returned by sandbox exec --detach

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox commands close-stdin`

```
close-stdin

▲ sandbox commands close-stdin [options]

Send EOF to a command started with --detach --stdin

Arguments:

    <name>        Sandbox with a running session
    <command-id>  ID returned by sandbox exec --detach

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox commands output`

```
output

▲ sandbox commands output [options]

Wait for a command to finish, then print its text output (not binary-safe). Use sandbox commands logs to stream output while it runs.

Arguments:

    <name>        Sandbox with a running session
    <command-id>  ID returned by sandbox exec --detach

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Options:

    --stream <value>  Output stream to print (default both) [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox domain`

```
domain

▲ sandbox domain [options]

Print the public domain for a port in a running sandbox

Arguments:

    <name>    The name of the sandbox
    <number>  Published port number

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox users`

```
sandbox users

▲ sandbox users [options] <command>

For command help, run `sandbox users <command> --help`

Commands:

    create  <name> <username>                      Create a Linux user with an isolated home directory
    exec    <name> <username> <command> [...args]  Run a command as a Linux user
```

## `sandbox users create`

```
create

▲ sandbox users create [options]

Create a Linux user with an isolated home directory

Arguments:

    <name>      The name of the sandbox
    <username>  Linux user name

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox users exec`

```
exec

▲ sandbox users exec [options]

Run a command as a Linux user

Arguments:

    <name>      The name of the sandbox
    <username>  Linux user name
    <command>   Executable
    [...args]   Command arguments

Options:

    --workdir, -w <str>                Working directory (defaults to the user's home) [optional]
    --env <key=value>, -e=<key=value>  Environment variables for the command
    --timeout <num UNIT>               Maximum command duration [optional]

Flags:

    --detach    Start the command and print its ID without waiting [optional]
    --stdin     Forward local stdin, or keep detached stdin open for later writes [optional]
    --help, -h  show help [optional]

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]
```

## `sandbox groups`

```
sandbox groups

▲ sandbox groups [options] <command>

For command help, run `sandbox groups <command> --help`

Commands:

    create       <name> <groupname>             Create a Linux group and its shared directory
    add-user     <name> <groupname> <username>  Add a user to a group
    remove-user  <name> <groupname> <username>  Remove a user from a group
```

## `sandbox groups create`

```
create

▲ sandbox groups create [options]

Create a Linux group and its shared directory

Arguments:

    <name>       The name of the sandbox
    <groupname>  Linux group name

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox groups add-user`

```
add-user

▲ sandbox groups add-user [options]

Add a user to a group

Arguments:

    <name>       The name of the sandbox
    <groupname>  Linux group name
    <username>   Linux user name

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox groups remove-user`

```
remove-user

▲ sandbox groups remove-user [options]

Remove a user from a group

Arguments:

    <name>       The name of the sandbox
    <groupname>  Linux group name
    <username>   Linux user name

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox copy`

```
copy

▲ sandbox copy [options]

Copy files between your local filesystem and a remote sandbox

Arguments:

    <src>  The source file to copy from local file system, or a sandbox_name:path from a remote sandbox
    <dst>  The destination file to copy to local file system, or a sandbox_name:path to a remote sandbox

Flags:

    --recursive, -r  Copy a directory and everything in it. The contents of src end up inside dst. [optional]
    --help, -h       show help [optional]

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]
```

## `sandbox read`

```
read

▲ sandbox read [options]

Print a file from a sandbox to stdout.

Arguments:

    <name>  The name of the sandbox
    <path>  The path of the file to read

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox write`

```
write

▲ sandbox write [options]

Write stdin to a file in a sandbox, replacing it if it exists.

Arguments:

    <name>  The name of the sandbox
    <path>  The path of the file to write

Options:

    --mode, -m <mode>  Octal file permissions, e.g. 755 for an executable script [optional]

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]

Examples:

– Write a file from a heredoc

  $ sandbox write my-sandbox /vercel/sandbox/hello.js <<'EOF'
console.log("hello");
EOF

– Upload a local file

  $ sandbox write my-sandbox /vercel/sandbox/app.js < ./app.js
```

## `sandbox connect`

```
connect

▲ sandbox connect [options]

Start an interactive shell in an existing sandbox

Arguments:

    <name>  The name of the sandbox

Flags:

    --sudo               Give extended privileges to the command. [optional]
    --no-extend-timeout  Do not extend the sandbox timeout while running an interactive command. Only affects interactive executions. [optional]
    --help, -h           show help [optional]

Options:

    --workdir, -w <str>                The working directory to run the command in [optional]
    --env <key=value>, -e=<key=value>  Environment variables to set for the command

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]
```

## `sandbox snapshot`

```
snapshot

▲ sandbox snapshot [options]

Take a snapshot of the filesystem of a sandbox

Flags:

    --stop      Confirm that the sandbox will be stopped when snapshotting [optional]
    --silent    Don't write snapshot ID to stdout [optional]
    --help, -h  show help [optional]

Options:

    --expiration <num UNIT>  The expiration time of the snapshot. Use 0 for no expiration. [optional]

Arguments:

    <name>  The name of the sandbox

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]
```

## `sandbox snapshots`

```
sandbox snapshots

▲ sandbox snapshots [options] <command>

For command help, run `sandbox snapshots <command> --help`

Commands:

    ls | list                                    List snapshots for the specified account and project.
    get          <snapshot_id>                   Get details of a snapshot.
    tree         <name>                          Show the snapshot ancestry tree for a sandbox.
    rm | delete  <snapshot_id> [...snapshot_id]  Delete one or more snapshots.
```

## `sandbox drives`

```
sandbox drives

▲ sandbox drives [options] <command>

For command help, run `sandbox drives <command> --help`

Commands:

    ls | list                        List drives for the specified account and project.
    get-or-create  <name>            Create a drive if it does not already exist, or retrieve it.
    fork           <parent> <name>   Fork a drive with a new name, inheriting the parent drive's data, max size and region.
    rm | delete    <name> [...name]  Delete one or more drives.
```

## `sandbox drives get-or-create`

```
get-or-create

▲ sandbox drives get-or-create [options]

Create a drive if it does not already exist, or retrieve it.

Arguments:

    <name>  Drive name to create or retrieve

Options:

    --max-size <SIZE>  Maximum drive size, e.g. 200GiB or 2TiB (bytes if no unit). Fixed after creation. If omitted, a default of 1 TiB is used (1 GiB for Hobby). [optional]
    --region <REGION>  Region where the drive is created. [optional]

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox drives fork`

```
fork

▲ sandbox drives fork [options]

Fork a drive with a new name, inheriting the parent drive's data, max size and region.

Arguments:

    <parent>  Parent drive name
    <name>    Forked drive name

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox config`

```
sandbox config

▲ sandbox config [options] <command>

For command help, run `sandbox config <command> --help`

Commands:

    list                      <name>                    Display the current configuration of a sandbox
    vcpus                     <name> <COUNT>            Update the vCPU count of a sandbox
    timeout                   <name> <num UNIT>         Set the timeout for new sessions; a higher value extends a running session
    persistent                <name> <true|false>       Enable or disable automatic restore of the filesystem between sessions
    region                    <name> <REGION>           Update the region of a sandbox (will be applied to all new sessions)
    failover-regions          <name> <REGION,...|none>  Update the failover regions of a sandbox (replaces the existing list)
    network                   <name> <NETWORK_ID|none>  Attach or detach a sandbox's Secure Compute network (requires an Enterprise plan). Changes apply on the next session.
    network-id                <name> <NETWORK_ID|none>  Update the Secure Compute network of a sandbox (requires an Enterprise plan)
    mounts                    <name>                    Update the drives mounted on a sandbox (replaces all existing mounts, applied to all new sessions). Pass no --mount flag to remove them.
    network-policy            <name>                    Update the network policy of a sandbox
    snapshot-expiration       <name> <DURATION|none>    Update the default snapshot expiration of a sandbox
    keep-last-snapshots       <name> <COUNT>            Update the snapshot retention policy (keep only the N most recent snapshots) of a sandbox
    keep-last-snapshots-for   <name> <DURATION|none>    Update the expiration applied to snapshots kept by the retention policy
    delete-evicted-snapshots  <name> <true|false>       When "true" (the default), snapshots evicted by the keep-last-snapshots policy are deleted immediately; when "false", they keep the default expiration.
    current-snapshot          <name> <snapshot_id>      Update the current snapshot of a sandbox
    ports                     <name>                    Update the published ports of a sandbox. Replaces all existing published ports.
    tags                      <name>                    Update the tags of a sandbox. Replaces all existing tags with the provided tags.
```

## `sandbox config network-policy`

```
network-policy

▲ sandbox config network-policy [options]

Update the network policy of a sandbox

Arguments:

    <name>  The name of the sandbox

Options:

    --network-policy <MODE>                            Network policy mode: "allow-all" or "deny-all"
      - allow-all: sandbox can access any website/domain
      - deny-all: sandbox has no network access
    Omit this option and use --allowed-domain / --allowed-cidr / --denied-cidr / --request-header / --request-header-from-env / --network-policy-file for custom policies. [optional]
    --allowed-domain <str>                             Domain to allow traffic to (creates a custom network policy). Supports "*" for wildcards for a segment (e.g. '*.vercel.com', 'www.*.com'). If used as the first segment, will match any subdomain.
    --allowed-cidr <str>                               CIDR to allow traffic to (creates a custom network policy). Takes precedence over 'allowed-domain'.
    --denied-cidr <str>                                CIDR to deny traffic to (creates a custom network policy). Takes precedence over allowed domains/CIDRs.
    --request-header <domain:header=value>             Set an HTTP request header on outbound requests to a domain (creates a custom network policy). Format "domain:header=value". The value is everything after the "=", so it may contain ":" and "=". The value appears in the command line, where other processes on the machine can read it, so use --request-header-from-env for a secret. The domain is allowed implicitly. Add --allowed-domain '*' to keep every other domain allowed. Supports the same wildcards as --allowed-domain.
    --request-header-from-env <domain:header=ENV_VAR>  Like --request-header, but read the value from an environment variable, so a secret stays out of the command line. Format "domain:header=ENV_VAR".
    --network-policy-file <FILE>                       Read the whole network policy from a JSON file (use - for stdin). Use it for rules the other flags cannot express, such as a header limited to some HTTP methods. Reading the file or stdin keeps secrets out of the command line. Cannot be combined with the other network policy flags.
    The file holds the SDK's NetworkPolicy as JSON. Keys marked ? are optional; unknown keys are rejected.
      policy  = "allow-all" | "deny-all"
              | { "allow"?: ["<domain>", ...] | { "<domain>": [rule, ...] },
                  "subnets"?: { "allow"?: ["<CIDR>", ...], "deny"?: ["<CIDR>", ...] } }
      rule    = { "match"?: match, plus exactly one action:
                  "transform": [{ "headers"?: { "<name>": "<value>" } }]
                  "forwardURL": "https://<proxy>"
                  "response": { "statusCode": 200-599, "headers"?: { "<name>": "<value>" },
                                "body"?: "<text>", "contentType"?: "<type>" } }
      match   = { "path"?: matcher, "method"?: ["GET", ...],
                  "queryString"?: [pair, ...], "headers"?: [pair, ...] }
      matcher = { "exact": "<s>" } | { "startsWith": "<s>" } | { "regex": "<RE2>" }
      pair    = { "key"?: matcher, "value"?: matcher }
    A domain may use "*" wildcards like --allowed-domain. An empty rule list allows the domain with no rules. Rules on a domain run in order and the first match wins; a rule without "match" matches every request. Methods in one list are ORed; query-string and header pairs are ANDed.
    Example: {"allow":{"*":[],"registry.npmjs.org":[{"match":{"method":["GET","HEAD"]},"transform":[{"headers":{"authorization":"Bearer ..."}}]}]}} [optional]
    --mode <MODE>                                      Alias for --network-policy. [optional]

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]

Examples:

– Set an Authorization header from an environment variable and allow every other domain

  $ NPM_AUTH="Bearer $NPM_TOKEN" sandbox config network-policy my-sandbox --allowed-domain '*' --request-header-from-env registry.npmjs.org:authorization=NPM_AUTH

– Set a header whose value is not secret

  $ sandbox config network-policy my-sandbox --allowed-domain '*' --request-header api.example.com:x-source=ci
```

## `sandbox config network-id`

```
network-id

▲ sandbox config network-id [options]

Update the Secure Compute network of a sandbox (requires an Enterprise plan)

Arguments:

    <name>             Sandbox name to update
    <NETWORK_ID|none>  Secure Compute network ID (requires an Enterprise plan), or "none" to detach

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]
```

## `sandbox config network`

```
network

▲ sandbox config network [options]

Attach or detach a sandbox's Secure Compute network (requires an Enterprise plan). Changes apply on the next session.

Arguments:

    <name>             Sandbox name to update
    <NETWORK_ID|none>  Secure Compute network ID (requires an Enterprise plan), or "none" to detach

Auth & Scope:

    --token <pat_or_oidc>   A Vercel authentication token. If not provided, will use `VERCEL_AUTH_TOKEN` or `VERCEL_OIDC_TOKEN`, then the token stored in your system, then `VERCEL_TOKEN`, or will start a log in process. [optional]
    --project <my-project>  The project name or ID to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_PROJECT_ID with VERCEL_TOKEN. [optional]
    --scope <my-team>       The scope/team to associate with the command. Can be inferred from VERCEL_OIDC_TOKEN, or read from VERCEL_ORG_ID with VERCEL_TOKEN. [alias: --team] [optional]

Flags:

    --help, -h  show help [optional]

Examples:

– Create a sandbox on a Secure Compute network (requires an Enterprise plan)

  $ sandbox create --network-id your_network_id_here

– Attach or change the network for an existing sandbox (requires an Enterprise plan)

  $ sandbox config network my-sandbox your_network_id_here

– Detach the Secure Compute network for the next session (Enterprise only)

  $ sandbox config network my-sandbox none
```

## `sandbox login`

```
login

▲ sandbox login [options]

Log in to the Sandbox CLI

Flags:

    --help, -h  show help [optional]
```

## `sandbox logout`

```
logout

▲ sandbox logout [options]

Log out of the Sandbox CLI

Flags:

    --help, -h  show help [optional]
```
