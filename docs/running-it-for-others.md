# Running Couched for other people

You need a server with Docker, an address with HTTPS in front of it, and an Anthropic or OpenAI API key. A Claude subscription is only for running Couched yourself.

## Start

```bash
cp .env.production.example .env.production     # then fill it in
docker compose -f compose.production.yaml --env-file .env.production up -d --build
```

It won't start until the settings it needs are there. Three of them are secrets: paste what `openssl rand -hex 32` prints, a different one each, and keep a copy. Without `SECRETS_ENCRYPTION_KEY`, the Claude keys people have added can't be read any more. A new `BETTER_AUTH_SECRET` signs everyone out, and also lifts the pauses kept for deleted accounts and resets the counts of login tries, because those are kept under names made with it.

Couched listens on port 4280 of the server itself, not to the outside. Point your proxy (Caddy, nginx, Cloudflare Tunnel) at `http://127.0.0.1:4280`. It has to be HTTPS on the outside: without it, browsers don't say where a request comes from, and nothing can be deleted.

## Become the admin

Emails aren't confirmed, so nobody can take your address by typing it first: signing up with it needs a link that only the server's log has.

```bash
docker compose -f compose.production.yaml --env-file .env.production logs app | grep setup
```

Open it and sign up. Then `/admin` is yours: the daily limits, who comes, what it costs, and messages from Contact. **Data**, beside it, shows the whole database, read only: what people wrote in their sessions too, so tell them that in your privacy notice. Passwords, sign-in tokens and keys are never shown.

## Behind a proxy

Too many logins or sign-ups from one address are stopped for a while. To tell people apart, Couched needs to know which header your proxy puts their address in: `COUCHED_IP_HEADER=cf-connecting-ip` for Cloudflare. Only name a header the proxy always writes itself, otherwise anyone can make one up. With a list such as `x-forwarded-for`, the last address is used: the one your proxy added. It won't start without it: everyone would count as one address, and one person could use up everyone's sign-ups.

### Cloudflare

The simplest way in: the server calls Cloudflare, so no web port has to be open and nobody can go around it.

1. In Cloudflare, make a tunnel (Zero Trust, Networks, Tunnels). Give it your address as public hostname, with `http://app:4280` as the service. Zero Trust asks for a card; `cloudflared tunnel login`, `create`, `route dns` and `token` do the same without one.
2. Put its token in `CLOUDFLARE_TUNNEL_TOKEN`, and set `COUCHED_IP_HEADER=cf-connecting-ip`.
3. Add `--profile tunnel` after `--env-file .env.production` whenever you start or update.

Leave Rocket Loader, Email Address Obfuscation and Web Analytics off: they add scripts to pages, and Couched only lets its own run. Leave Bot Fight Mode off too: it stops assistants from connecting (MCP).

### Robots

People signing up and writing through Contact can be checked by Cloudflare Turnstile, which is free and works behind any proxy. Make a widget for your address in Cloudflare (mode: Managed) and put its two keys in `COUCHED_TURNSTILE_SITE_KEY` and `COUCHED_TURNSTILE_SECRET`. Most people see nothing. With only one of the two set, Couched won't start.

## Privacy

`/privacy` says what is kept, who sees it and how to delete it, and changes with your setup: which model, and whether Turnstile is on. Put your name and how to reach you in `COUCHED_RUN_BY`: privacy law in many countries asks for both. It also says that backups are gone within a month, so don't keep them longer.

## Sources

Some of the scales and manuals the Coach reads from are free to download, but don't say whether a site open to everyone may use them. `COUCHED_LEAVE_OUT=ctrs,annomi` leaves those two out until you have asked their owners. The names are the ids in `server/rag/sources.ts`. Set it before the first start: what was already read in stays.

## Being found

Search engines are told to stay away unless you put `COUCHED_SEARCH=on` in `.env.production`. Leave it off for a clinic or a course. With it on, the homepage, **How it works** and the page of each skill can be listed; sessions, chats, practice and `/admin` never are. Then:

1. Open `/robots.txt` and `/sitemap.xml` on your address, to see that both are there.
2. Add the site to [Google Search Console](https://search.google.com/search-console) and [Bing Webmaster Tools](https://www.bing.com/webmasters), and give each the address of the sitemap.
3. Behind Cloudflare, check that it isn’t set to block search or AI crawlers you want.

## Update

```bash
git pull
docker compose -f compose.production.yaml --env-file .env.production up -d --build
```

The database is brought up to date first, and the app starts only if that worked. Nothing answers for a few seconds meanwhile.

After changing something in `.env.production`, this puts it to work without those seconds:

```bash
sh scripts/switch.sh
```

It starts a second copy beside the running one, moves people over once that one is healthy, and replaces the app. Whichever stops first finishes the replies it is writing. For half a minute both need to fit in the server's memory. It counts on the tunnel: a proxy of your own that asks port 4280 still gets no answer for a few seconds.

### By itself

Every change on `main` that passes all the checks on GitHub becomes `ghcr.io/couched/couched:live`: the same image the browser went through. This fetches it, copies the database and switches over in the same way, so nobody notices. If the new one doesn't start, the running one just goes on:

```bash
sh scripts/update.sh
```

Run it every minute with the line at the top of that file. The server asks, so GitHub needs no key to it and never learns where it is. `COUCHED_RELEASE` names another image, such as your fork's. It doesn't touch `compose.production.yaml`, the scripts or your settings: when a change needs those, copy them over first. Going back doesn't undo what a new version changed in the database, so a migration must leave the version before it working.

## Back up

Everything is in Postgres. This copies it into `backups/`, checks the copy and deletes those older than two weeks:

```bash
sh scripts/backup.sh
```

Run it every night with the line at the top of that file. The copies hold what people wrote, so keep them as carefully as the server, and keep some somewhere else too, such as your host's own backups.

To put one back, on a new server or after a disaster:

```bash
alias couched='docker compose -f compose.production.yaml --env-file .env.production'
couched stop app
couched exec -T db pg_restore -U couched -d couched --clean --if-exists --single-transaction < backups/couched-….dump
couched up -d
```

## What runs

- **app** runs as a user without rights, on a disk it can't write to except for the downloaded sources.
- **migrate** changes the database, then stops.
- **db** is Postgres with pgvector, reachable only by the other two.
- **tunnel**, if you use it, connects to Cloudflare and passes on what comes from there.

What you type goes to the model provider you chose. If a clinic or a course uses it, you need a data-processing agreement with that provider, and no real client information either way.
