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

## 1. Make a key for GitHub

On your own computer, not on the server:

```sh
ssh-keygen -t ed25519 -f ~/.ssh/family_site_deploy -N "" -C "github actions deploy"
```

## 2. Let the key run only the update script

Sign in to the server as the user who owns `/opt/family-site` and can run `docker`. Add one line to `~/.ssh/authorized_keys`. After the options, put the contents of `~/.ssh/family_site_deploy.pub` from your computer:

```
restrict,command="/opt/family-site/deploy/update.sh" ssh-ed25519 AAAA... github actions deploy
```

`restrict` stops port forwarding, agent forwarding and the terminal. `command=` runs the update script for each connection with this key, also when the client asks for a different command.

## 3. Record the host key of the server

On your own computer:

```sh
ssh-keyscan -p 22 family.example
```

Compare the result with the output of this command on the server. The fingerprints must be the same:

```sh
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
```

## 4. Add the secrets and the variable

On GitHub, open the repository. Go to **Settings**, then **Secrets and variables**, then **Actions**.

Add these secrets:

| Secret               | Value                                                       |
| -------------------- | ----------------------------------------------------------- |
| `DEPLOY_HOST`        | The address of the server, for example `family.example`.    |
| `DEPLOY_USER`        | The user of step 2.                                         |
| `DEPLOY_SSH_KEY`     | The full private key, the file `~/.ssh/family_site_deploy`. |
| `DEPLOY_KNOWN_HOSTS` | The output of `ssh-keyscan` from step 3.                    |
| `DEPLOY_PORT`        | Optional. Only when SSH is not on port 22.                  |

On the tab **Variables**, add this variable:

| Variable     | Value                                                                               |
| ------------ | ----------------------------------------------------------------------------------- |
| `DEPLOY_URL` | The address of the site, for example `https://family.example`. No slash at the end. |

Then delete the private key from your computer, or keep it in a safe place.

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
