# WMNBot

Unified inbox and automation for WhatsApp, Telegram, Messenger, and Instagram — with keyword rules, workflows, and an optional multi-tenant SaaS layer.

[![Version](https://img.shields.io/badge/version-2.1.0-blue.svg)](https://github.com/MaestroNero/MWhatsapp_Bot)
[![Node](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](https://nodejs.org)
[![MySQL](https://img.shields.io/badge/mysql-%3E%3D8.0-orange.svg)](https://www.mysql.com)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

**Original author:** [Maestro Nero](https://github.com/MaestroNero)

You may use, modify, and redistribute this project under the [MIT License](LICENSE). Keep the copyright notice and this attribution in any substantial copy.

The UI defaults to **English** (LTR). Arabic remains available from the language toggle in the header.

Screenshots below come from a local run with the fictional demo database. They contain no real customers, phone numbers, or credentials.

## Screenshots

| | |
|---|---|
| Public site | Login |
| ![Public homepage](docs/screenshots/01-home.png) | ![Login](docs/screenshots/02-login.png) |
| Operations dashboard | Unified inbox |
| ![Dashboard](docs/screenshots/04-dashboard.png) | ![Inbox](docs/screenshots/05-inbox.png) |
| Keyword rules | Contacts |
| ![Rules](docs/screenshots/06-rules.png) | ![Contacts](docs/screenshots/07-contacts.png) |
| Analytics | Platform admin |
| ![Analytics](docs/screenshots/08-analytics.png) | ![Admin](docs/screenshots/03-admin.png) |

## What it does

Every channel goes through the same pipeline: contact lookup, blocks, blocked words, staff handoff, workflows, keyword rules, optional AI, then a reply on the same channel.

| Channel | How it connects | Contact key |
|---|---|---|
| WhatsApp | QR from the WhatsApp page, or the official Cloud API | phone, or `wa:<number>` for Cloud API |
| Telegram | Customers message the bot in a private chat | `tg:<chat id>` |
| Messenger | Page token and app secret on the Channels page | `fb:<PSID>` |
| Instagram | Professional account linked to the same page | `ig:<IGSID>` |

The SaaS layer adds customer signup, plans, subscriptions, a customer home at `/dashboard`, and a super-admin home at `/admin`. Details: [`docs/SAAS.md`](docs/SAAS.md).

## Features

- Unified inbox and per-channel reply
- Keyword rules, templates, and a visual workflow builder
- Scheduled messages and broadcasts
- Spam controls, blocked words, audit log
- Optional OpenAI-compatible replies
- Social publishing to a Facebook Page, Instagram, and a Telegram channel
- Products and orders on the contact profile
- English UI by default, with an Arabic language toggle

## Requirements

| Requirement | Minimum |
|---|---|
| Node.js | 18 |
| MySQL or MariaDB | 8.0 / 10.6 |
| npm | 9 |

## Install

```bash
git clone https://github.com/MaestroNero/MWhatsapp_Bot.git
cd MWhatsapp_Bot
npm install
cp .env.example .env
```

Create an empty database, point `DATABASE_URL` at it, and set `SESSION_SECRET` (at least 16 characters) and `WEBHOOK_SECRET` (at least 8 characters).

Apply the current schema, then load the fictional demo rows if you want the screens above:

```bash
npm run db:push
mysql -u USER -p nexusflow < data/demo/nexusflow_demo.sql
```

`data/demo/nexusflow_demo.sql` is safe to publish. It has sample plans, rules, templates, and made-up conversations. It does **not** include user accounts, password hashes, sessions, or API tokens.

Create your own admin locally. Do not commit the password:

```bash
ALLOW_DEFAULT_ADMIN_SEED=true DEFAULT_ADMIN_PASSWORD='choose-a-strong-password' npx tsx scripts/bootstrap-admin.ts
npm run dev
```

Open `http://localhost:5000`.

To regenerate the fictional rows on an empty workspace: `npx tsx script/seed-public-demo.ts`.

The older file `database_schema_export.sql` is a legacy schema export. Prefer `npm run db:push` for the tables this server actually uses.

## Configuration

Copy names from [`.env.example`](.env.example). Typical values:

```env
DATABASE_URL=mysql://user:password@localhost:3306/nexusflow
SESSION_SECRET=change_me_to_a_long_random_string
WEBHOOK_SECRET=change_me_too
PORT=5000
OPENAI_API_KEY=
TELEGRAM_BOT_TOKEN=
TELEGRAM_ADMIN_CHAT_ID=
```

Channel tokens and bot settings can also be saved from the UI. They stay in your database and should not be committed.

| Topic | Doc |
|---|---|
| Database shape | [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) |
| Import and export | [DATABASE_IMPORT_EXPORT.md](DATABASE_IMPORT_EXPORT.md) |
| Database manager | [DB_MANAGER_GUIDE.md](DB_MANAGER_GUIDE.md) |
| Telegram bot | [TELEGRAM_BOT_ENHANCED_GUIDE.md](TELEGRAM_BOT_ENHANCED_GUIDE.md) |
| SaaS layer | [docs/SAAS.md](docs/SAAS.md) |

## Project layout

```
client/          React + Vite UI (English default)
server/          Express API, inbox, channels, WhatsApp, Telegram
shared/          Drizzle schema and shared route types
migrations/      Extra SQL
data/demo/       Fictional demo database (no credentials)
docs/screenshots Screenshots used in this README
```

## License and attribution

MIT License. Copyright (c) 2026 Maestro Nero.

You may use, copy, modify, merge, publish, and distribute this software. Any substantial copy must keep the [LICENSE](LICENSE) copyright notice and credit the original author, **Maestro Nero** ([github.com/MaestroNero](https://github.com/MaestroNero)).
