# Automatic deploys

When you change the code yourself, GitHub can update your site after each change to `main`. This document says how to set that up.

You do not need this to run a site. Without it, you update the site by hand. See "Update the site" in [install.md](install.md).

## How it works

Two workflows work together:

1. **CI** (`.github/workflows/ci.yml`) runs on each push. It runs the checks and the tests, and it tests the production containers.
2. **Deploy** (`.github/workflows/deploy.yml`) starts when CI is complete on `main`, and only if CI passed. It connects to your server over SSH and runs `deploy/update.sh` with the commit that CI tested. Then it asks the site for its health.

Deploy sends the tested commit. Thus a newer commit that CI did not pass does not go to the site. Only one deploy runs at a time. A pull request never deploys.

The SSH key that GitHub holds can run only `deploy/update.sh`. It cannot open a shell or forward a port. The script accepts only a commit of `main`.

The server must have the site from the source code. That is the first way to install in [install.md](install.md). The examples below use the folder `/opt/family-site`.

Deploy does nothing until the repository has the variable `DEPLOY_URL` (step 4).

Do steps 1 to 4 on your own computer, not on the server. First set three names in the terminal. The commands below use them. Use your own values:

```sh
SERVER=family.example        # the address of the server
SERVER_USER=deploy           # the user on the server who owns /opt/family-site and can run docker
SITE=https://family.example  # the address of the site, with no slash at the end
```

You must be able to sign in to the server with `ssh "$SERVER_USER@$SERVER"` before you start.

## 1. Make a key for GitHub

```sh
ssh-keygen -t ed25519 -f ~/.ssh/family_site_deploy -N "" -C "github actions deploy"
```

This makes two files. `~/.ssh/family_site_deploy` is the private key, for GitHub. `~/.ssh/family_site_deploy.pub` is the public key, for the server.

## 2. Put the key on the server, locked to the update script

This command adds one line to `~/.ssh/authorized_keys` on the server. The line has the public key, with two options before it:

```sh
printf 'restrict,command="/opt/family-site/deploy/update.sh" %s\n' "$(cat ~/.ssh/family_site_deploy.pub)" |
  ssh "$SERVER_USER@$SERVER" 'umask 077; mkdir -p ~/.ssh; cat >> ~/.ssh/authorized_keys'
```

`restrict` stops port forwarding, agent forwarding and the terminal. `command=` runs the update script for each connection with this key, also when the client asks for a different command.

Make sure that the lock works. This command asks the server for a shell command, and the update script must refuse it:

```sh
ssh -i ~/.ssh/family_site_deploy -o IdentitiesOnly=yes "$SERVER_USER@$SERVER" "ls /"
```

The correct answer is `Expected a full commit SHA of 40 characters. Got: ls /`. If you see a list of folders, the key is not locked. Then delete the line from `authorized_keys` on the server and do this step again.

Do not run this command with no text at the end. With no text, the script updates the site to the newest commit.

## 3. Record the host key of the server

```sh
ssh-keyscan "$SERVER" 2>/dev/null > /tmp/family_site_known_hosts
ssh-keygen -lf /tmp/family_site_known_hosts
```

The second command shows the fingerprints that your computer got. Compare them with the fingerprints that the server gives:

```sh
ssh "$SERVER_USER@$SERVER" 'for key in /etc/ssh/ssh_host_*_key.pub; do ssh-keygen -lf "$key"; done'
```

The fingerprints must be the same. If SSH is not on port 22, add `-p PORT` to `ssh-keyscan` and to each `ssh` command.

## 4. Add the secrets and the variable

With the `gh` program, in the folder of the repository:

```sh
gh secret set DEPLOY_HOST --body "$SERVER"
gh secret set DEPLOY_USER --body "$SERVER_USER"
gh secret set DEPLOY_SSH_KEY < ~/.ssh/family_site_deploy
gh secret set DEPLOY_KNOWN_HOSTS < /tmp/family_site_known_hosts
gh variable set DEPLOY_URL --body "$SITE"
```

If SSH is not on port 22, also run `gh secret set DEPLOY_PORT --body "PORT"`.

The variable `DEPLOY_URL` is the switch. From this moment, each change to `main` that passes CI goes to the site.

You can also add them in the browser. On GitHub, open the repository. Go to **Settings**, then **Secrets and variables**, then **Actions**.

| Secret               | Value                                                       |
| -------------------- | ----------------------------------------------------------- |
| `DEPLOY_HOST`        | The address of the server, for example `family.example`.    |
| `DEPLOY_USER`        | The user of step 2.                                         |
| `DEPLOY_SSH_KEY`     | The full private key, the file `~/.ssh/family_site_deploy`. |
| `DEPLOY_KNOWN_HOSTS` | The contents of `/tmp/family_site_known_hosts` from step 3. |
| `DEPLOY_PORT`        | Optional. Only when SSH is not on port 22.                  |

On the tab **Variables**, add this variable:

| Variable     | Value                                                                               |
| ------------ | ----------------------------------------------------------------------------------- |
| `DEPLOY_URL` | The address of the site, for example `https://family.example`. No slash at the end. |

GitHub now has the private key. Keep the file in a safe place, or delete it from your computer with this command:

```sh
rm ~/.ssh/family_site_deploy /tmp/family_site_known_hosts
```

## 5. Try it

On the tab **Actions**, open **Deploy** and select **Run workflow**. A green run means that the server got the commit, built the containers and answered.

The run is in the environment **production** of the repository. To approve each deploy by hand, add yourself as a required reviewer of that environment in the settings of the repository.

## What the update script does

`deploy/update.sh` does these steps on the server:

1. It gets `main` from GitHub.
2. It refuses a commit that is not on `main`.
3. It stops if the site already runs a newer commit.
4. It moves the folder to the commit. Your `.env` and your data stay.
5. It builds the images and starts the containers again. It waits until the app is healthy.
6. It deletes the old image layers.

The app applies the database changes when it starts. To be safe, make a backup before a large update. See [backup.md](backup.md).

You can also run the script by hand on the server:

```sh
/opt/family-site/deploy/update.sh
```

## Stop the automatic deploys

Delete the variable `DEPLOY_URL`, or delete the line in `authorized_keys` on the server.

If the SSH port of the server accepts only some addresses, the runners of GitHub cannot connect. Their addresses change frequently. The locked key is the protection here, not a list of addresses.
