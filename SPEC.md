# CricArena Application Specification

**Status:** Current implementation baseline  
**Date:** 2026-09-23  
**Repository:** `playzone`

## 1. Product Summary

CricArena is a grassroots sports platform for organizing cricket and badminton activities. It supports player accounts, tournaments, teams, match scheduling, live scoring, scorecards, rankings, performance views, and administration.

The application currently has two sports experiences:

- **Cricket:** registration, tournament management, teams, live cricket scoring, scorecards, rankings, and player performance.
- **Badminton:** tournament management, participants, match scheduling, live scoring, standings, rankings, and scorer assignment.

The application is implemented as a Next.js App Router application with React and TypeScript.

## 2. Current Product Decisions

- The landing page `/` is the login page.
- Users can continue as a guest from the login page.
- Player registration is available at `/register`.
- Authenticated users access a left-sidebar dashboard.
- The main cricket navigation includes Tournaments, Profile, Players, Teams, Matches, Rankings, and Performance.
- The Matches area supports live, upcoming, completed, tournament-backed, and standalone matches.
- Tournament-backed match creation reuses the existing tournament match flow.
- Standalone match creation allows custom teams and player names without a tournament.
- MongoDB is used when `MONGODB_URI` is configured; otherwise the application uses local JSON files.
- Uploaded files are stored under `public/uploads` during local development.

## 3. User Roles

### 3.1 Guest

Guests receive a signed session cookie with a synthetic guest identity. After guest entry, the guest lands directly on `/matches` and can browse the match list and match details.

Current guest capabilities:

- Open the application without registering.
- Browse authenticated pages that only require a session.
- View tournaments and matches where the page permits it.

Guest restrictions:

- Cannot create standalone matches.
- Cannot create tournaments or tournament-backed matches.
- Clicking any dashboard navigation item or changing sport sends the guest to the login landing page and preserves the requested destination.
- Choosing `Continue as guest` from that login landing page always returns to `/matches`; it never grants guest access to the requested protected destination.
- Exception, the live auction: guests can watch an auction read-only. The login page has a `Watch the live auction` button, the guest landing page (`/matches`) shows a `Watch live` banner, and the menu has a `Live Auction` item. They open `/auctions/live`, which goes straight to the live auction (a list when several are live, a notice when none is). Inside an auction the guest can move between its Auction, Teams and Players pages. Guests cannot bid, sell, import, edit, or see players' contact details.
- Guest write permissions should be reviewed for every future write endpoint. The session exists for exploration, but it is not a registered player account.

### 3.2 Player

A registered player signs in with a mobile number and password.

Player capabilities include:

- Manage their profile and photos.
- Browse tournaments.
- Join tournaments and submit payment references.
- Create teams where permitted.
- View matches involving their teams or tournaments they organize.
- View player profiles, rankings, and performance.

### 3.3 Tournament Organizer

Any registered player can create a tournament. The user who creates a tournament is its organizer. Any registered player can also create a match, including a match inside an existing tournament; the creating user becomes the match owner. Other users can view existing tournaments and matches, but cannot modify them. The organizer/owner can:

- Edit or delete the tournament according to the existing route authorization.
- Manage tournament participants.
- Create tournament-backed matches.
- Reschedule scheduled matches.
- Score, undo, and complete matches belonging to the tournament.
- Manage tournament teams and match setup.

### 3.4 Administrator

The administrator is a normal account with `role: "admin"`.

Administrators can:

- Access the admin dashboard.
- Manage users.
- View and manage all cricket matches.
- Manage tournament-backed and standalone matches.
- Use the normal login flow.

The admin account is seeded from environment values, with development defaults when values are absent.

## 4. Authentication and Account Flows

### 4.1 Login

Route: `/`

The landing page contains:

- Mobile number input.
- Password input.
- Sign-in action.
- Forgot-password flow.
- Continue as guest action.
- Link to player registration.

The login API validates the mobile/password pair, seeds the configured admin account, and creates an HTTP-only signed session cookie.

### 4.2 Registration

Route: `/register`

Registration collects:

- Name.
- Mobile number.
- Gender.
- Age.
- Playing role.
- Password.
- Payment and UTR fields where applicable to the existing registration flow.

The password is stored as an scrypt hash. Registration does not require OTP verification. A successful registration creates a session immediately.

### 4.3 Guest Login

Endpoint: `POST /api/auth/guest`

The endpoint creates a signed session for a synthetic guest user. No user record is written to JSON or MongoDB.

### 4.4 Password Reset

The reset flow uses OTP verification and allows the user to set a new password. The reset endpoint also signs the user in after a successful reset.

### 4.5 Session

Session characteristics:

- Cookie name: `cric_session`.
- HTTP-only cookie.
- SameSite `lax`.
- Secure in production.
- Thirty-day expiry.
- HMAC-signed payload.
- Secret source: `AUTH_SECRET`, then `OTP_SECRET`, then a development fallback.

## 5. Navigation and Pages

### 5.1 Shared Dashboard

Most authenticated pages use `DashboardShell`, which provides:

- Current sport selector.
- Application identity.
- User identity.
- Left navigation on desktop.
- Horizontal navigation on smaller screens.
- Theme switcher.
- Logout confirmation dialog.

### 5.2 Cricket Pages

| Route | Purpose |
|---|---|
| `/` | Login landing page |
| `/register` | Player registration |
| `/login` | Dedicated login page and reset-password entry |
| `/profile` | Current player profile |
| `/players` | Player directory |
| `/players/[id]` | Public/player detail view |
| `/tournaments` | Browse tournaments |
| `/tournaments/new` | Create a tournament |
| `/tournaments/[id]` | Tournament details, participants, teams, matches, standings |
| `/tournaments/[id]/matches/new` | Create a tournament-backed cricket match |
| `/tournaments/[id]/teams/new` | Create a team in a tournament |
| `/matches` | Live, upcoming, and completed cricket matches |
| `/matches/new` | Choose a tournament or create a standalone match |
| `/matches/[matchId]` | Match detail, live scoreboard, scorecard, squads, overs, progress, commentary, and info |
| `/teams/new` | Create a standalone team |
| `/teams/[teamId]` | Manage or inspect a team |
| `/rankings` | Cricket rankings |
| `/performance` | Current player performance |
| `/admin` | Administrator dashboard |
| `/join/cricket/[id]` | Public/invite cricket tournament join route |

### 5.3 Badminton Pages

| Route | Purpose |
|---|---|
| `/badminton` | Badminton overview |
| `/badminton/new` | Create a badminton tournament |
| `/badminton/tournaments` | Browse badminton tournaments |
| `/badminton/[id]` | Badminton tournament detail |
| `/badminton/[id]/control` | Tournament control room |
| `/badminton/[id]/live` | Live badminton tournament view |
| `/badminton/[id]/matches/[matchId]/score` | Badminton scoring screen |
| `/badminton/matches` | Badminton matches |
| `/badminton/matches/[matchId]` | Badminton match detail |
| `/badminton/players` | Badminton players |
| `/badminton/rankings` | Badminton rankings |
| `/badminton/scoring` | Badminton scoring desk |
| `/join/badminton/[id]` | Public/invite badminton tournament join route |

## 6. Cricket Tournament Workflow

1. A registered player creates a tournament.
2. The organizer defines the tournament name, description, venue, entry fee, and match dates.
3. Players browse the tournament.
4. A player opens the tournament and joins it.
5. If an entry fee applies, the player uses the configured UPI details and submits a UTR/reference value.
6. The organizer creates teams and adds players.
7. The organizer creates tournament-backed matches.
8. The organizer selects two teams, overs, date, and venue. Neither the toss nor the playing XI/roles are decided at this point — both teams' full rosters are attached to the match as-is, and many matches are scheduled ahead of when they'll actually start.
9. The match opens in scorer mode.
10. Before any ball-by-ball events can be recorded: the scorer confirms each team's playing squad (at least 2 players, with no fixed 11-player requirement), optionally a 12th man, and that team's captain/vice-captain/wicketkeeper for this match, via `POST /api/matches/[matchId]/lineup` (once per team) — this narrows the team's roster on the match down to the selected playing squad. The scorer also conducts the toss (toss-winning team and bat/bowl decision) via `POST /api/matches/[matchId]/toss`; this determines which side bats first in the first innings.
11. The scorer records ball-by-ball events.
12. The system derives scores, wickets, overs, batsman cards, bowler cards, extras, commentary, and result data from the event log.
13. The scorer completes the match.
14. Completed match data is added to the tournament scorecard history and feeds performance/ranking calculations where supported.

## 7. Matches

### 7.1 Matches Navigation

The cricket sidebar contains a `Matches` entry at `/matches`.

The Matches page shows all created matches to authenticated users and groups them into:

- **Live now:** matches with `status: "live"`.
- **Upcoming:** matches with `status: "scheduled"`, displayed with an `Upcoming` badge.
- **Past:** matches with `status: "completed"`, displayed with a `Past` badge.

Every authenticated user can view the full match list. The match creator or an administrator can open scorer mode; other users receive the live scoreboard and match details in view-only mode.

### 7.2 Tournament-Backed Match Creation

Route: `/tournaments/[id]/matches/new`

The existing form supports:

- Two team slots: Team A and Team B.
- Search and select existing tournament teams.
- Add a new team from the team picker.
- Overs per side.
- Match date.
- Venue.

Each selected team's **entire current roster** is attached to the match automatically — the form does not ask which players are playing, nor for captain/vice-captain/wicketkeeper/12th man. Managing who's actually on a team (adding players, including unregistered players by name + mobile) is done from that team's own page (`/teams/[teamId]`), not from match creation. The toss is also intentionally **not** collected here — see §8 below. Together this lets an organizer schedule a match without needing to know the final XI, roles, or who'll call the toss until it actually starts.

The form posts to `POST /api/tournaments/[id]/matches` and redirects to `/matches/[matchId]`.

### 7.3 Standalone Match Creation

Route: `/matches/new`

The page provides both:

- A list of tournaments managed by the current user.
- The same team setup wizard (`MatchSetupWizard`) used for tournament-backed matches, minus the tournament attachment — real registered teams are used (not free-text names), so completed standalone matches still attribute performance/stats correctly.

The match setup wizard lets organizers add registered or newly created players inline after selecting or creating each team.

After selecting or creating Team A, the setup wizard opens an inline roster step where the organizer can search and add registered players or create and add a new player. The organizer must add at least 2 players before continuing to Team B, then repeats the roster step for Team B. Existing team rosters can be updated during setup, and the entire selected roster is attached to the match.

Endpoint: `POST /api/matches`. Like the tournament-backed flow, only the two teams (full roster) and match logistics are collected — no toss, playing XI, or roles.

Standalone matches have no tournament ID and store the creating user as `ownerId`. They use the same `LiveMatch` structure and scorer as tournament-backed matches.

### 7.4 Match Actions

| Endpoint | Purpose |
|---|---|
| `GET /api/matches/[matchId]` | Fetch match and computed live state |
| `PATCH /api/matches/[matchId]` | Reschedule a scheduled match |
| `POST /api/matches/[matchId]/lineup` | Confirm one team's playing XI, 12th man, captain, vice-captain, and wicketkeeper for this match before scoring can begin |
| `POST /api/matches/[matchId]/toss` | Decide the toss (winning team + bat/bowl decision) before scoring can begin |
| `POST /api/matches/[matchId]/events` | Add a scoring event |
| `POST /api/matches/[matchId]/undo` | Undo the latest scoring event |
| `POST /api/matches/[matchId]/complete` | Complete a ready match |
| `POST /api/matches/[matchId]/scorers` | Grant/revoke the Scorer role for a match |

Match management (reschedule, delete) is restricted to the owner, the tournament organizer (for tournament matches), or an administrator. Scoring-related actions (toss, events, undo, complete) are additionally open to anyone granted the Scorer role — assigned per-match via `POST /api/matches/[matchId]/scorers`, or per-tournament (covering every match in it) via `POST /api/tournaments/[id]/scorers` — both restricted to the owner/organizer/admin to assign.

## 8. Cricket Scoring Model

The scoring engine uses immutable-style event replay semantics:

- Delivery events are the source of truth.
- Scoreboard values are computed from the event history.
- Undo removes the latest event and recomputes the state.
- Both teams' full rosters are attached at match creation; each team's playing squad (minimum 2 players), optional 12th man, captain, vice-captain, and wicketkeeper are confirmed once per team from the scorer screen before any delivery can be recorded (`POST /api/matches/[matchId]/lineup`) — this narrows that team's roster to the selected players, so only selected squad members are selectable as openers/bowlers/new batters for the rest of the match. The lineup can be larger or smaller than 11 and cannot be changed once confirmed.
- The toss (winning team + bat/bowl decision) is optional at match creation and is instead decided once, from the scorer screen, before any delivery can be recorded — it determines which side bats first in the first innings and cannot be changed after the toss is set.
- A match starts with the first innings.
- Ending the first innings creates the second innings with batting and bowling sides swapped.
- A scheduled match becomes live after the first scoring event.
- The scorer can mark either batter at the crease as `retd ht`; this does not count as an out dismissal. The batter remains available to return later, and a replacement batter is selected normally.
- The scorer can change the bowler while an over is in progress. A mid-over change does not complete or reset the over: the replacement bowler starts with the over's existing legal-ball progress and bowls until six legal balls have been reached.
- A match becomes complete only when the scoring engine reports it is ready.

Supported event concepts include:

- Legal runs.
- Wides.
- No-balls.
- Byes.
- Leg-byes.
- Wickets.
- Opening batters.
- New batter selection.
- Retiring a batter hurt; the scorer can mark a batter `retd ht`, send a replacement batter in, and later select the retired-hurt batter again.
- Bowler selection.
- Mid-over bowler changes; selecting another bowler preserves the current over's legal-ball count and remaining balls, and the next bowler completes the over.
- Innings end.

The scoreboard exposes:

- Live score.
- Scorecard.
- Squads.
- Overs.
- Progress.
- Commentary.
- Match info.

## 9. Teams

Teams may be associated with one or more tournaments. A team contains:

- Team ID.
- Name.
- Owner.
- Logo.
- Captain and vice-captain where configured.
- Player membership.
- Creation timestamp.
- Tournament associations.

Team management supports adding and removing players, team updates, and logo uploads subject to existing authorization.

## 10. Player Profiles and Performance

Player profile capabilities include:

- View profile information.
- Update personal and playing details.
- Change password.
- Upload and delete profile photos.
- View performance summaries.
- View rankings and player detail pages.

Performance and ranking data is derived from stored tournament and match records. Live score completion is the point at which detailed match statistics become available to downstream views.

Rankings (`/rankings`), the player directory (`/players`), and player performance (`/performance`, `/players/[id]`) contain **no placeholder or sample data**. `getLeaderboardData` and `getPlayerPerformance` (`src/lib/stats.ts`) aggregate strictly from real completed matches, combining two sources:

- Completed matches attached to a tournament (`Tournament.matches`).
- Completed standalone matches created from `/matches/new` (`listCompletedStandaloneMatches` in `src/lib/live-matches.ts`), whose scorecards are rebuilt on demand from the live match's event log since they are never copied into a tournament.

A previous build auto-seeded a read-only "CricArena Demo Cup" sample tournament so these pages had something to show before scoring existed. That seeding has been removed; `src/lib/demo-data.ts` now only performs a one-time cleanup that deletes the sample tournament if it is still present in storage from before this change. Rankings, leaderboards, and player statistics update automatically as matches are completed — no manual refresh or reseed step is required.

## 11. Badminton

## 10. Cricket Auctions

Routes:

- `/auctions` lists auction rooms.
- `/auctions/new` creates an auction from registered teams and players.
- `/auctions/[id]` is the live auction room.

An auction contains registered teams, a purse for every team, a player pool, an organizer, bid history, auction round, and sold/unsold state. The organizer or an administrator controls the room:

- Bring the next player into the room.
- See the current player and current leading bid.
- Click a team bid button to place the next bid.
- The opening bid is exactly the player's ₹1,000 base price. Each later accepted bid must be exactly ₹1,000 above the current bid. The team currently leading the bid is disabled until another team bids.
- Mark the player Sold, deducting the final price from the winning team's purse and adding the player to that auction squad.
- Mark the player Pass / Unsold.
- Bring unsold players back after the pending pool is exhausted for another round.
- Complete the auction when no pending or unsold players remain.

All authenticated users can view the live board. The board shows team purse balances, spend, bought squads, player status, and the current bid. All purse, bid, and sold-price values are displayed in Indian rupees, not crores. Auction mutations are server-authorized and persisted through the existing JSON/Mongo storage adapter.
### Owners, retained players, live edits and co-organisers

- A team owner or a retained player belongs to that team directly and is never in the auction pool: registration, sheet import and manual add all refuse them (an owner who registers just gets his details attached to the team). The Players page lists them as "Owner" / "Retained" with their team.
- An owner who plays shows in the team's squad with photo and role, marked OWNER, with no base or bid price, and is not counted in the nine auction players.
- The organiser can add (a registered player found by name or mobile, or a name typed in), remove and re-price pool players before and during the auction.
- The organiser can correct teams during or after the auction (`POST /api/auctions/[id]/adjust`): change a price, move a player to another team, send him back to the pool or mark him unsold, or put a pool player straight into a team. Purses follow the prices, squad size and purse limits still apply, a retained player can only have his price changed, and every change can be undone.
- The creator or an admin can add co-organisers (registered players, by name or mobile) on the Edit page. A co-organiser has organiser rights but cannot manage co-organisers or delete the auction.


## 11. Badminton

Badminton is implemented as a separate sport experience with its own domain modules and UI.

Supported capabilities include:

- Create badminton tournaments.
- Add participants.
- Create badminton matches.
- Generate random schedules.
- Assign scorers.
- Score live matches.
- View live match state.
- Manage tournament control-room operations.
- View standings and rankings.
- View badminton players and matches.

Badminton match and tournament APIs are under `/api/badminton` and use badminton-specific validation and scoring logic.

## 12. Administrator Features

The admin area supports user administration:

- List users.
- Update user details and roles where allowed.
- Delete users.
- Promote or maintain administrator access through the configured admin account.

Admin authorization is based on the authenticated user's `role: "admin"`.

## 13. API Surface

### Authentication and Accounts

- `POST /api/auth/login`
- `POST /api/auth/guest`
- `POST /api/auth/logout`
- `POST /api/auth/change-password`
- `POST /api/auth/reset-password`
- `POST /api/register`
- `POST /api/otp/send`
- `POST /api/otp/verify`
- `GET /api/profile`
- `PATCH /api/profile`
- `POST /api/profile/photos`
- `DELETE /api/profile/photos`

### Cricket Tournaments and Teams

- `GET|POST /api/tournaments`
- `GET|PATCH|DELETE /api/tournaments/[id]`
- `POST /api/tournaments/[id]/join`
- `POST|DELETE /api/tournaments/[id]/participants`
- `GET|POST /api/tournaments/[id]/teams`
- `GET|POST /api/tournaments/[id]/matches`
- `POST|DELETE /api/tournaments/[id]/scorers`
- `GET|POST /api/teams`
- `GET|PATCH|DELETE /api/teams/[teamId]`
- `POST|DELETE /api/teams/[teamId]/players`
- `DELETE /api/teams/[teamId]/players/[playerId]`
- `POST /api/teams/[teamId]/logo`
- `POST|DELETE /api/teams/[teamId]/co-owners`

### Cricket Matches

- `POST /api/matches`
- `GET|PATCH /api/matches/[matchId]`
- `POST /api/matches/[matchId]/lineup`
- `POST /api/matches/[matchId]/toss`
- `POST /api/matches/[matchId]/events`
- `POST /api/matches/[matchId]/undo`
- `POST /api/matches/[matchId]/complete`
- `POST|DELETE /api/matches/[matchId]/scorers`

### Badminton

- `GET|POST /api/badminton`
- `GET|POST /api/badminton/tournaments`
- `GET|PATCH|DELETE /api/badminton/tournaments/[id]`
- `POST /api/badminton/tournaments/[id]/join`
- `GET|POST /api/badminton/tournaments/[id]/matches`
- `PATCH|DELETE /api/badminton/tournaments/[id]/matches/[matchId]`
- `POST /api/badminton/tournaments/[id]/matches/[matchId]/score`
- `PATCH|DELETE /api/badminton/tournaments/[id]/matches/[matchId]/scorer`
- `POST /api/badminton/tournaments/[id]/schedule`

### Administration

- `PATCH|DELETE /api/admin/users/[id]`

## 14. Data Storage

### 14.1 Storage Selection

The storage adapter checks `MONGODB_URI`:

- If configured, records are read from MongoDB.
- If absent, records are read from JSON files in `data/`.

The database name defaults to `cricarena` and can be overridden by `MONGODB_DB`.

### 14.2 Local JSON Files

The local development data model includes files such as:

- `data/registrations.json`
- `data/tournaments.json`
- `data/teams.json`
- `data/live-matches.json`
- Additional sport-specific data files created by the application.

The `data/` directory is ignored by Git.

### 14.3 MongoDB Migration

The migration command is:

```bash
npm run migrate:mongo
```

It loads environment variables from `.env.local` when present and migrates the existing JSON data into MongoDB.

### 14.4 File Uploads

Local profile and team uploads use `public/uploads`. This storage is not persistent on typical serverless deployments and should be replaced by object storage before production reliance.

## 15. Environment Configuration

Primary environment variables:

```env
MONGODB_URI=
MONGODB_DB=cricarena
AUTH_SECRET=
OTP_SECRET=
ADMIN_MOBILE=
ADMIN_PASSWORD=
ADMIN_NAME=
NEXT_PUBLIC_LEAGUE_NAME=PlaySome
NEXT_PUBLIC_LEAGUE_FULL_NAME=PlaySome
NEXT_PUBLIC_REG_FEE=500
NEXT_PUBLIC_UPI_ID=
NEXT_PUBLIC_UPI_PAYEE_NAME=PlaySome
```

Development behavior:

- Without `MONGODB_URI`, local JSON storage is used.
- Without admin variables, development admin defaults are used by the current implementation.
- Without `AUTH_SECRET` or `OTP_SECRET`, a development fallback secret is used. A production deployment must set a strong secret.

### 15.1 League Branding

`NEXT_PUBLIC_LEAGUE_NAME` and `NEXT_PUBLIC_LEAGUE_FULL_NAME` (default `PlaySome`, see `src/lib/config.ts`) are the single source of truth for league branding shown throughout registration, onboarding, rankings, and player stats copy (e.g. the registration welcome message, the success screen, "{league} Rankings", "{league} Rating"). Sequential player ids (`PlaySome-A001`, …) are also derived from this value via `ID_PREFIX` in `src/lib/registrations.ts`, and the exported `PLAYER_ID_PATTERN` from that module is the shared regex other modules (e.g. badminton) must use to validate player ids — no module should hardcode the league prefix or a literal brand string in registration/onboarding copy. The overall app/product name (`CricArena`, `appConfig.appName`) is a separate, unrelated brand string and is out of scope for league-name changes.

## 16. Commands

```bash
npm install
npm run dev
npm run dev:lan
npm run lint
npm run build
npm start
npm run migrate:mongo
```

Use `npm run dev` for local development. Use `npm run build && npm start` for a production-mode local run.

## 17. Non-Functional Requirements

### Security

- Passwords must never be stored in plaintext.
- Session cookies must remain HTTP-only.
- Production deployments must provide strong auth and OTP secrets.
- API authorization must be enforced server-side, not only in UI controls.
- Guest access must not grant player or organizer privileges.
- Upload validation and storage must be hardened before production.

### Reliability

- Scoring updates must preserve event ordering.
- Match completion must be idempotent or reject already-completed matches safely.
- MongoDB connection failures should return actionable server errors.
- Local JSON fallback must not be unintentionally enabled in production.

### Usability

- Match status must be visible at a glance.
- Live matches must link directly to the live scoring view.
- Upcoming and completed matches must remain discoverable from the Matches navigation.
- Forms must report validation errors close to the affected action.
- Mobile layouts must support dashboard navigation and scoring workflows.

## 18. Known Gaps and Recommended Next Work

1. Add automated end-to-end tests for login, guest access, tournament creation, standalone match creation, and scoring.
2. Add explicit route-level guest restrictions to all write APIs.
3. Add a formal shared schema for standalone match creation instead of manual request validation.
4. Add match visibility rules for standalone matches so participants can discover them without relying only on the creator's match list.
5. Add persistent cloud object storage for profile and team photos.
6. Add production safeguards that require `MONGODB_URI`, `AUTH_SECRET`, and `OTP_SECRET` outside local development.
7. Remove or resolve existing repository lint errors in unrelated components.
8. Add audit history for administrative changes and match scoring actions.
9. Add pagination and filtering for large player, tournament, and match collections.
10. Expand ranking and performance calculations with verified completed-match test fixtures.
11. Add notifications for tournament joins, match scheduling, scorer assignment, and match completion.
12. Document the badminton data model and scoring rules in the same depth as cricket.

## 19. Acceptance Criteria for the Current Build

The current build is considered functionally aligned when:

- `/` presents login and guest access.
- `/register` creates a player account after OTP verification.
- A registered user can create and browse tournaments.
- A player can join a tournament and submit the required payment reference.
- A tournament organizer can create teams and tournament matches.
- A user can open Matches and distinguish live, upcoming, and completed matches.
- A registered user can create a standalone match from `/matches/new`.
- A standalone match opens the same scorer used for tournament matches.
- Match events, undo, rescheduling, and completion work through server-side authorization.
- Badminton tournament, scheduling, scoring, and standings routes remain available.
- The application can run locally with JSON storage or with MongoDB configured through `.env.local`.

## Installable app (PWA)

- `app/manifest.ts` + icons in `public/icons` make the web app installable (Android, iPhone via Add to Home Screen, laptops via Chrome/Edge).
- `public/sw.js` caches only static assets (`/_next/static/`, `/icons/`) and shows `/offline.html` when a page can't load. `/api/*` and pages are never cached, so scoring and live auction data always come from the server.
- The service worker is registered only in production (`PwaRegister`). `/sw.js` is served with no-cache headers so updates apply quickly.
- "Install app" button lives in the sidebar footer (`InstallApp`).

### Owner as a registered player; owner search
- Whoever becomes a team owner (via "Add team" with an owner, or Change owner later) leaves the player pool and shows only as the owner. Any older duplicate is also hidden in views and removed on the next write to the auction.
- Owner fields search registered players by name or mobile number (`OwnerPicker`); a full 10-digit number can still be used for someone who hasn't registered yet.

### Retaining a registered player directly
- In the Retention panel the organiser can search a registered player (name or mobile), enter the retained price (up to the max retention price) and click Retain. No previous squad is needed. `POST .../retention {action:"retain", teamId, mobile|registrationId, price}`.
- It is a draft pick like the previous-squad choice: Lock moves him onto the team at that price (purse reduced, RTM per rules) and out of the pool; Unlock puts him back. Not allowed for owners, players retained elsewhere, or sold players.
- Team squad rows (retained and bought players) show the player's photo like the owner row. Photos are carried onto the squad entry when a player is bought or retained, and older entries pick it up from the pool entry or the player's account.

### Team logos
- Organisers can add a logo when creating a team (Setup), and add, change or remove it on any existing team (setup row and the Teams view, in every auction state). The browser shrinks it to 256px JPEG; it is stored in the `avatars` collection (id `team-<auction>-<team>`) and shown from `/api/avatar/...?v=<timestamp>`. Teams without a logo show their initials.
- Shown on team cards, the live team list, the Retention panel and the setup rows. API: `POST/PATCH .../teams` accept `logo` (JPEG data URL; `null` removes it on PATCH).
- Team cards show the owner with a photo (placeholder when none) and the name in large type. Clicking a player's photo in the Players section opens it enlarged (`ZoomablePhoto`); the name still opens the profile. The paste-a-sheet "Load previous squads" button is hidden (`SHOW_SQUAD_SHEET` in `SetupPanel`); retention is set in the Retention panel.

### Auction teams in the main Teams list
- A team made in an auction (Add team) is mirrored as an app team (`Team.auctionRef`), kept in step when it is renamed, gets a logo or a new owner, and removed if it is withdrawn in setup (unless it has since joined a tournament). Its owner sees it under Teams; admins see every team. Teams from before this are added the first time an admin opens Teams (`backfillAuctionTeams`). Squads are copied live: retained players, players bought (sold, RTM, live edits, undo) and an owner who plays appear on the app team as soon as they change (`syncAuctionSquads`, only when the squads actually change), and Teams refreshes any stale squad when opened.
- The player profile photo (main Players section) opens enlarged when clicked.

### Search in Players and Teams (main app)
- `/players?q=` searches by name or player number (e.g. PlaySome-A010); admins can also search by mobile number (so the box can't be used to check whether a number is registered). `/teams?q=` searches team names. Plain GET forms (`ListSearch`), so they work without JavaScript.
