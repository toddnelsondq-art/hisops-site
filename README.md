# hisops.com company site

Public company page for HIS Management Group Inc., plus the Privacy Policy and SMS Terms that Twilio and the carriers require for text-message approval.

Static HTML, deployed by Netlify from this repo. Edit the `.html` files and push.

Colors, font and logo match the HIS OPS app (`app/next/next.css` and
`app/assets/` in the hismanagementops repo). `logo.png`, `favicon.png` and
`apple-touch-icon.png` are made from the same image as the app icons.

## DQ Hub Trivia (`/trivia/`)

A phone page for department visitors, shared by link plus one password.
The page is in `trivia/`; the questions are in `netlify/trivia_questions.json`
and are only sent by the `trivia` function (`netlify/functions/trivia.js`)
when the password matches the `TRIVIA_PASSWORD` environment variable in
Netlify. `netlify.toml` blocks `/netlify/*` so the questions can't be read
as a plain file. The same page also lives in the hismanagementops repo
(`app/trivia/`, `data/trivia_questions.json`).
