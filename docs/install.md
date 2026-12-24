# Install the family site

This document says how to put the site on a server, set it up for your family and keep it in good condition.

One install is the site of one family. It runs in Docker and has three parts: the app, a PostgreSQL database and a web server that gives HTTPS.

## What you need

| Thing          | Details                                                                                                                                                                           |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A server       | A VPS or a home server with Linux. The processor is `amd64` or `arm64`. A Raspberry Pi 4 or 5 with a 64-bit system is `arm64`. Nobody tested the site on an `arm64` computer yet. |
| Memory         | 2 GB. With 1 GB, add swap space: a photo from an iPhone needs approximately 500 MB while the app reads it.                                                                        |
| Disk           | 3 GB for the programs, and the space for the photos of the family. The site keeps two smaller copies of each photo, not the original file.                                        |
| Docker         | Docker Engine with the Compose plugin. `docker compose version` must show version 2.24 or later.                                                                                  |
| A domain       | A domain or a subdomain for the family, for example `family.example`.                                                                                                             |
| A mail account | An account that can send email with SMTP. You need the server name, the port, the user name and the password.                                                                     |
| Open ports     | 80 and 443 from the internet to the server.                                                                                                                                       |

The site sends each sign-in link and each invite by email. Without a mail account that works, nobody can sign in.

A home server needs a public address. Your router must send the ports 80 and 443 to the server. If your provider does not give you a public address, use the third way of "The web server" below with a tunnel.

## The two ways to install

| Way                  | For whom                                                                                                    | You need                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| From the source code | You want the newest code, you change the code, or you want the automatic deploys of [deploy.md](deploy.md). | Git. The server builds the images. This takes some minutes. |
| From a release       | You only want to run the site.                                                                              | Nothing more. The server gets images that are ready.        |

The steps are the same but for step 2 and for the updates.

A release exists only after the project publishes its first version. Look at the page **Releases** of the repository. If it is empty, install from the source code.

## 1. Point the domain to the server

At the company that has your domain, add an `A` record for the domain with the IPv4 address of the server. If the server has an IPv6 address, also add an `AAAA` record.

Wait until the record works. This command on your computer must show the address of the server:

```sh
dig +short family.example
```

## 2. Get the files

Sign in to the server. Use a folder such as `/opt/family-site`.

**From the source code:**

```sh
git clone https://github.com/Odd-Orbit-Software/fado.git /opt/family-site
cd /opt/family-site
```

**From a release:** on the page **Releases** of the repository, copy the address of the file `family-site-X.Y.Z.tar.gz` of the newest release. Then:

```sh
mkdir -p /opt/family-site
cd /opt/family-site
curl -L -o family-site.tar.gz THE-ADDRESS-OF-THE-FILE
tar -xzf family-site.tar.gz --strip-components 1
```

## 3. Write the settings

```sh
cp .env.example .env
chmod 600 .env
```

Open `.env` in an editor and set these values:

| Setting             | Value                                                                                                                                                    |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `APP_DOMAIN`        | Your domain, with no `https://`.                                                                                                                         |
| `COMPOSE_FILE`      | The web server. See the next section.                                                                                                                    |
| `POSTGRES_PASSWORD` | A long random value. `openssl rand -hex 24` makes one. Do not change it after the first start.                                                           |
| `SMTP_HOST`         | The name of the mail server.                                                                                                                             |
| `SMTP_PORT`         | `587` or `465`. Your mail company tells you which.                                                                                                       |
| `SMTP_USER`         | The user name of the mail account.                                                                                                                       |
| `SMTP_PASSWORD`     | The password of the mail account.                                                                                                                        |
| `MAIL_FROM`         | The sender that your relatives see, for example `Kelly Family <family@family.example>`. The mail account must have permission to send from this address. |

The app refuses a mail server that has no encryption.

`.env` has passwords. Only you must be able to read it. Keep a copy in a safe place, not on the server.

### The web server

The line `COMPOSE_FILE` in `.env` selects how the site gets HTTPS. Use one of these three values.

**A server with no other web site.** This is the default:

```sh
COMPOSE_FILE=compose.yaml:deploy/compose.caddy.yaml
```

A [Caddy](https://caddyserver.com/) container listens on the ports 80 and 443. It gets a certificate from Let's Encrypt for `APP_DOMAIN` and renews it. You do nothing more.

**A server that already runs caddy-docker-proxy.** Some servers have one Caddy for many sites, with [caddy-docker-proxy](https://github.com/lucaslorentz/caddy-docker-proxy):

```sh
COMPOSE_FILE=compose.yaml:deploy/compose.caddy-proxy.yaml
CADDY_NETWORK=caddy
```

`CADDY_NETWORK` is the name of the Docker network of that Caddy. The app joins the network, and Caddy reads the labels of the app container.

**The name with `www`.** This is optional, and it is for the two Caddy values above. The site has one name, `APP_DOMAIN`. If a second name also points to the server in the DNS, put it in `APP_REDIRECT_DOMAINS`:

```sh
APP_REDIRECT_DOMAINS=www.family.example
```

Caddy gets a certificate for that name also, and sends each visitor to the same page on `APP_DOMAIN`. For more than one name, put a space between the names. Do not put a name here before it points to the server, because Caddy cannot get its certificate.

**Your own reverse proxy or a tunnel.** For nginx, Traefik, a Cloudflare Tunnel and others:

```sh
COMPOSE_FILE=compose.yaml:deploy/compose.port.yaml
APP_PORT=8080
PUBLIC_URL=https://family.example
```

The app is then at `http://127.0.0.1:8080` on the server, with no HTTPS. Your proxy must do these things:

- Give HTTPS to the family and send each request to `127.0.0.1:8080`.
- Send the headers `X-Forwarded-For` and `X-Forwarded-Proto`. The app believes these headers, so only your proxy must be able to get to the port.
- Accept uploads of 32 MB. In nginx that is `client_max_body_size 32m;`.

## 4. Start the site

**From the source code:**

```sh
docker compose up -d --build
```

**From a release:**

```sh
docker compose pull
docker compose up -d
```

Look at the containers:

```sh
docker compose ps
```

After approximately one minute, `app` and `db` must show `healthy`. Open `https://family.example` in a browser. The page says "This site is not set up".

## 5. Set up the family

A new site has no accounts. The app writes a setup link in its log. Only a person who can read the log can set up the site.

1. Get the link:

   ```sh
   docker compose logs app | grep "no accounts"
   ```

2. Open the link in your browser.
3. Type the name of the family, for example "The Kelly Family".
4. Type your name and your email address. You become the first admin.
5. Add the crest of the family, or skip this step. You can add it later in the site settings.

You are now signed in.

If the link does not work, the app started again after it wrote the link. Do step 1 again and use the last link in the log.

## 6. Make sure that email works

Do this before you sign out. If email does not work, you cannot get a sign-in link.

1. On the site, open **Members** and invite a second email address of your own.
2. Look for the invite in the mailbox of that address. Look in the spam folder too.

If no email comes, read the log:

```sh
docker compose logs app | grep -i -E "mail|smtp"
```

Correct the `SMTP` values in `.env`. Then start the app again with `docker compose up -d` and send a new invite.

Emails go to the spam folder less frequently when the domain of `MAIL_FROM` has SPF and DKIM records. Your mail company has instructions for these records.

## 7. Start the backups

A site with no backup can lose the photos and the stories of the family. Set `COMPOSE_PROFILES=backup` and `BACKUP_PASSWORD` in `.env`, then:

```sh
docker compose up -d
docker compose run --rm backup once
```

[backup.md](backup.md) has the settings, the copy to a second place and the restore.

## 8. Invite the family

The site is ready. On the page **Members**, invite your relatives. Each member can invite more relatives.

These things are in the site settings, for an admin:

- the crest and the colours of the family
- the import of a GEDCOM file from a different program for genealogy
- the export of all the data
- the things that members removed

[reference.md](reference.md) says how each part of the site works.

## Update the site

Make a backup first:

```sh
docker compose run --rm backup once
```

**From the source code:**

```sh
cd /opt/family-site
deploy/update.sh
```

The script gets the newest `main`, builds the images and starts the containers again. [deploy.md](deploy.md) says how GitHub can run it for you.

**From a release:** read the notes of the new release. Then change the version in the two lines `APP_IMAGE` and `BACKUP_IMAGE` of `.env`, and run:

```sh
docker compose pull
docker compose up -d
```

If the notes of a release say that the files of Compose changed, get the new install file and replace `compose.yaml` and the folder `deploy`. Keep your `.env`.

The app applies the database changes when it starts. Your data stays. The site is not available for some seconds.

## All settings

| Setting                                                | Default                     | Meaning                                                                                                            |
| ------------------------------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `APP_DOMAIN`                                           | none                        | The domain of the site.                                                                                            |
| `COMPOSE_FILE`                                         | none                        | The files of Compose. See "The web server".                                                                        |
| `COMPOSE_PROJECT_NAME`                                 | `family-site`               | The name that Docker gives to the containers and the volumes. Change it only for a second site on the same server. |
| `APP_REDIRECT_DOMAINS`                                 | none                        | Other names that go to `APP_DOMAIN`, for example the name with `www`. See "The web server".                        |
| `PUBLIC_URL`                                           | `https://` and `APP_DOMAIN` | The address in the links of the emails. Set it only when it is different.                                          |
| `POSTGRES_PASSWORD`                                    | none                        | The password of the database.                                                                                      |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | port `587`                  | The mail server.                                                                                                   |
| `MAIL_FROM`                                            | none                        | The sender of each email.                                                                                          |
| `APP_IMAGE`, `BACKUP_IMAGE`                            | the newest release          | The images, for an install from a release.                                                                         |
| `APP_PORT`, `APP_BIND`                                 | `8080`, `127.0.0.1`         | The port of the app, for your own reverse proxy.                                                                   |
| `CADDY_NETWORK`                                        | `caddy`                     | The network of caddy-docker-proxy.                                                                                 |
| `COMPOSE_PROFILES`                                     | empty                       | `backup` starts the backup worker.                                                                                 |
| `BACKUP_…`, `TZ`, `RCLONE_CONFIG_…`                    |                             | See [backup.md](backup.md).                                                                                        |

After each change to `.env`, run `docker compose up -d`.

## Where the data is

Docker keeps the data in volumes. They stay when you stop or update the containers.

| Volume                   | Contents                                               |
| ------------------------ | ------------------------------------------------------ |
| `family-site_db`         | The database.                                          |
| `family-site_media`      | The photos, the files, the recordings and the crest.   |
| `family-site_caddy-data` | The HTTPS certificates. Only with the Caddy container. |

The backup files are in the folder `backups`, beside `compose.yaml`.

## Usual commands

Run each command in the folder of the site.

| Task                                 | Command                               |
| ------------------------------------ | ------------------------------------- |
| See the condition of the containers. | `docker compose ps`                   |
| Read the log of the app.             | `docker compose logs -f app`          |
| Stop the site. The data stays.       | `docker compose down`                 |
| Start the site.                      | `docker compose up -d`                |
| Make a backup now.                   | `docker compose run --rm backup once` |

The clock of the app is UTC. The app sends the reminders for events and the weekly email after 08:00 UTC.

## If something is wrong

**The browser shows a certificate error, or no page.** Caddy could not get a certificate. Make sure that the DNS record shows the address of this server and that the ports 80 and 443 are open. Then read `docker compose logs caddy`.

**`docker compose up` says that a variable is not set.** `.env` does not have that value. Step 3 lists the values.

**The app container starts again and again.** Read `docker compose logs app`. The first lines say which setting is wrong.

**No admin can sign in, because the email address is gone.** Give the account a new address in the database. Type the addresses with small letters:

```sh
docker compose exec db psql -U app -d app -c "update account set email = 'new@example.com' where email = 'old@example.com'"
```

Then ask for a sign-in link with the new address.

**An upload of a photo fails.** A photo can be 30 MB at most. With your own reverse proxy, make sure that it accepts uploads of that size.

## Remove the site

This command stops the containers and removes the database, the photos and the certificates. Nobody can get them back without a backup:

```sh
docker compose down -v
```

The backup files in the folder `backups` stay. Remove them yourself.
