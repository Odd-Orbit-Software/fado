# Backups

The site has a backup worker. It is a small container that makes one backup file each day. This document says how to start it, where the files go and how to put a backup back.

## What a backup has

One backup is one file. Its name has the time in UTC, for example `family-site-20270108T030000Z.tar`.

The file has:

- the database: the accounts, the tree, the stories, the albums, the events and the history
- the media folder: the photos, the pictures and files of people, the recordings and the crest

The file does not have:

- `.env`. Keep a copy of `.env` in a safe place, not on the server.
- the HTTPS certificate. Caddy gets a new certificate on a new server.

A backup is not the same as the export in the site settings. The export is for people to read. The site cannot load an export. Only a backup puts a site back.

## Start the daily backup

1. Open `.env` and set these lines:

   ```sh
   COMPOSE_PROFILES=backup
   BACKUP_PASSWORD=a-long-password-of-your-own
   TZ=Europe/Dublin
   ```

2. Start the worker:

   ```sh
   docker compose up -d
   ```

3. Make the first backup immediately, to see that it works:

   ```sh
   docker compose run --rm backup once
   ```

4. Look at the files:

   ```sh
   docker compose run --rm backup list
   ```

The worker then makes a backup each day at 03:00.

## Settings

All settings are in `.env`.

| Setting            | Default     | Meaning                                                                                       |
| ------------------ | ----------- | --------------------------------------------------------------------------------------------- |
| `COMPOSE_PROFILES` | empty       | `backup` starts the worker.                                                                   |
| `BACKUP_FOLDER`    | `./backups` | The folder on the server for the backup files.                                                |
| `BACKUP_HOUR`      | `3`         | The hour of the daily backup, from 0 to 23.                                                   |
| `TZ`               | `UTC`       | The time zone of that hour, for example `Europe/Dublin`.                                      |
| `BACKUP_KEEP_DAYS` | `14`        | The worker removes a backup that is older than this number of days. `0` keeps each backup.    |
| `BACKUP_PASSWORD`  | empty       | With a password, the worker encrypts each file. The name of the file then ends in `.tar.enc`. |
| `BACKUP_REMOTE`    | empty       | A second place for each backup. See below.                                                    |

A backup has all the data of the family, so set `BACKUP_PASSWORD`. Write the password down and keep it away from the server. Nobody can read an encrypted backup without its password.

The worker makes each file for the owner of the folder only. On most servers that owner is `root`.

## A second place

A backup on the same server does not help when the disk of the server fails. The worker can copy each backup to a second place with [rclone](https://rclone.org/). rclone can use most storage services, for example Backblaze B2, Amazon S3, an SFTP server and Google Drive.

rclone reads its settings from variables in `.env`. This example copies each backup to the folder `family-site` of a Backblaze B2 bucket:

```sh
BACKUP_REMOTE=b2:my-bucket/family-site
RCLONE_CONFIG_B2_TYPE=b2
RCLONE_CONFIG_B2_ACCOUNT=the-id-of-the-application-key
RCLONE_CONFIG_B2_KEY=the-application-key
```

The first part of `BACKUP_REMOTE` is the name of the remote, here `b2`. The variables of that remote start with `RCLONE_CONFIG_` and the same name in capital letters. The rclone documentation lists the variables of each service.

After a change to `.env`, start the worker again with `docker compose up -d`. Then make one backup with `docker compose run --rm backup once` and look in the second place.

The worker also removes the backups in the second place that are older than `BACKUP_KEEP_DAYS`. Give the worker a folder of its own there.

## Put a backup back

A restore replaces all that the site has now with the contents of one backup file. The members lose each change that they made after the time of the backup.

1. Find the name of the file:

   ```sh
   docker compose run --rm backup list
   ```

2. Stop the app:

   ```sh
   docker compose stop app
   ```

3. Start the restore. Replace `FILE` with the name of the file:

   ```sh
   docker compose run --rm backup restore FILE
   ```

4. The worker asks you to type `restore`. Type it and push Enter.
5. Start the app again:

   ```sh
   docker compose up -d
   ```

The worker reads the full backup before it changes the site. If the file is bad or the password is wrong, the site keeps what it has.

An encrypted backup needs the password that `BACKUP_PASSWORD` had when the worker made the file.

A backup of an earlier version of the site is good for a later version. The app applies the database changes when it starts.

## Move the site to a new server

1. On the old server, make a backup:

   ```sh
   docker compose run --rm backup once
   ```

2. Install the site on the new server. Do steps 1 to 4 of [install.md](install.md), with the same `BACKUP_PASSWORD` in `.env`. Do not open the setup link.
3. Copy the backup file from the folder `backups` of the old server to the folder `backups` of the new server.
4. On the new server, put the backup back. Use the steps of the section before this one.
5. Point the DNS of the domain to the new server.

The accounts come with the backup, so the members sign in as before.

## If a backup fails

Read the log of the worker:

```sh
docker compose logs backup
```

A failed backup leaves no file with a final name. The worker tries again the next day.
