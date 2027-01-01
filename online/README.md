# The online service

Sign-in, synced progress, leaderboards, clubs and live races run on [Supabase](https://supabase.com). The game works without it: with an empty `url` in `src/online/service.json`, the Online button disappears and everything else stays.

## Setting it up
1. **Database.** In the Supabase project, open the SQL editor, paste all of `setup.sql` and press Run. Running it again later is safe and keeps all data.
2. **Google.** In the [Google Auth Platform](https://console.cloud.google.com/auth/overview), set the audience to External and publish the app, then create a client of type Web application with this redirect URI: `https://<project>.supabase.co/auth/v1/callback`. Put its client ID and secret in Supabase under Authentication, Sign In / Providers, Google. The secret stays there. It never goes into the game or this repository.
3. **Addresses.** In Supabase under Authentication, URL Configuration, set the Site URL to `https://pardripp.github.io/PONMUDI-HILL/` and add these redirect URLs:
   - `https://pardripp.github.io/PONMUDI-HILL/`
   - `com.parthipbinu.ponmudi://signin` (the Android app)
   - `http://127.0.0.1:47622/signin` (the Windows program)
4. **Races.** In Supabase under Realtime, Settings, turn off "Allow public access", so race rooms are only open to the people in them.
5. **The game.** Put the project URL and the publishable key in `src/online/service.json`. Both are meant to be public. Never put the secret key there.

Adding a vehicle? Add its id and par to the list in `setup.sql` and run it again. A test checks that the two lists match.

## Looking after it
- **Names.** Three different reports hide a name, and others then see "Driver". To see reported names, run this in the SQL editor:
  ```sql
  select r.kind, r.target, count(*), coalesce(p.name, c.name) as name from ponmudi.reports r
  left join ponmudi.players p on p.id = r.target left join ponmudi.clubs c on c.id = r.target group by 1, 2, 4 order by 3 desc;
  ```
  If a name is fine, set `hidden = false` on that player or club and delete its reports.
- **Free plan.** The project pauses after a week without any activity. Open the Supabase dashboard and press Restore.
- **Honest times.** A ride counts only if it began online and at least as much time really passed as it claims. Times under half of par are refused. Someone determined could still cheat within those limits. Delete such a row from `ponmudi.bests` and `ponmudi.rides`.

## Trying it without a real project
```bash
node online/dev/service.mjs           # the game with a stand-in service, at http://localhost:5210/
node --test online/dev/server.test.mjs # the rules in setup.sql
node online/dev/play.mjs              # two players, in real browsers
```
These need Postgres 15 or newer, and Playwright for the browser.
