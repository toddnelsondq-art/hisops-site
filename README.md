# hisops.com company site

Public company page for HIS Management Group Inc., plus the Privacy Policy and SMS Terms that Twilio and the carriers require for text-message approval.

Static HTML, deployed by Netlify from this repo. Edit the `.html` files and push.

Colors, font and logo match the HIS OPS app (`app/next/next.css` and
`app/assets/` in the hismanagementops repo). `logo.png`, `favicon.png` and
`apple-touch-icon.png` are made from the same image as the app icons.

## DQ Hub Trivia (`/trivia/`)

A phone page for department visitors, shared by link plus one password.

- Players: `trivia/`. The questions are only sent by the `trivia` function
  (`netlify/functions/trivia.mjs`, logic in `netlify/trivia-core.js`) when the
  password matches the `TRIVIA_PASSWORD` environment variable in Netlify.
- Sounds: `trivia/sounds.js` makes the bell, clapping, cheering and buzzer in
  the browser (no sound files). Players turn them on or off on the home screen;
  in host mode the host taps Right or Wrong to play them.
- Editor: `trivia/admin/`, unlocked by `TRIVIA_ADMIN_PASSWORD`. Add, edit,
  move and delete questions and categories; saves go live right away.
- Storage: Netlify Blobs, store `trivia`, key `questions`. Each save also
  keeps the set before it under `questions-previous`. Until the first save,
  questions come from `netlify/trivia_questions.json` (the original set).
- `netlify.toml` blocks `/netlify/*`, `/test/*` and `/node_modules/*` because
  the whole repo is published.
- Tests: `npm test`.
