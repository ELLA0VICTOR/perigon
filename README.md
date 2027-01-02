<p align="center">
  <img src="app/public/icon.png" width="112" height="112" alt="Perigon logo: a ring made of a white half and a pink half, on green" />
</p>

<h1 align="center">Perigon</h1>

<p align="center">
  <img src="https://img.shields.io/badge/JavaScript-ES_Modules-F7DF1E?style=for-the-badge&logo=javascript&logoColor=F7DF1E&labelColor=20232A" alt="JavaScript ES modules" />
  <img src="https://img.shields.io/badge/Cloudflare-Workers-F38020?style=for-the-badge&logo=cloudflare&logoColor=F38020&labelColor=20232A" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/Durable_Objects-SQLite-F38020?style=for-the-badge&logo=sqlite&logoColor=F38020&labelColor=20232A" alt="Durable Objects with SQLite" />
  <img src="https://img.shields.io/badge/Node.js-22.19%2B-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=5FA04E&labelColor=20232A" alt="Node.js 22.19 or newer" />
</p>
<p align="center">
  <img src="https://img.shields.io/badge/Pi_SDK-2.0-F0AFBF?style=for-the-badge&labelColor=20232A" alt="Pi SDK 2.0" />
  <img src="https://img.shields.io/badge/Live_film-WebSocket-7FD1B5?style=for-the-badge&labelColor=20232A" alt="Live film over WebSocket" />
  <img src="https://img.shields.io/badge/Rule_tests-49_passing-1F6FEB?style=for-the-badge&labelColor=20232A" alt="49 rule tests passing" />
  <img src="https://img.shields.io/badge/License-MIT-0E5A48?style=for-the-badge&labelColor=20232A" alt="MIT license" />
</p>

<p align="center"><strong>Filmed today, or it isn't here.</strong></p>

<p align="center">
  A market for Pi where nobody can post a photo. Every seller films the item on the day, with a new code on paper beside it.<br />
  After 24 hours it is gone.
</p>

<p align="center">
  <a href="https://youtu.be/xPuS5mLbKzg">Watch the video (2:28)</a> ·
  <a href="https://perigon.deadletter.workers.dev/#sample">Try the sample</a> ·
  <a href="#for-judges">For judges</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#license">License</a>
</p>

<p align="center">
  <img src="media/screens.png" alt="Four phone screens with drawn samples: the market with its day wheel, one item with its code, a private film being checked, and the answer Unknown" />
</p>

## For judges

> **App not opening?** Your internet provider may be blocking its address (workers.dev). Try another network, or the free 1.1.1.1 app by Cloudflare. The video shows the full app working.

### See it in one minute, in any browser

No Pi Browser, account, wallet or second person needed.

1. Open **[Perigon](https://perigon.deadletter.workers.dev)**. The wheel is one day: new items start at the top and move round until they leave.
2. Tap an item. Compare the letters on the page with the letters on the paper in the film.
3. Open the **[sample answer](https://perigon.deadletter.workers.dev/#sample)**. It is what a buyer gets after asking a seller for proof. Type the code you see on the paper and tap **Check the code**.
4. Go back and type a wrong code twice. The answer turns into **Stop**.

Until six real items are up, drawn samples fill the page. Each one says "Sample" and cannot be bought.

### Test the whole thing, without Pi

You need a phone with a camera, a second device, a pen and paper.

| Step | Where | Do this | You should see |
| --- | --- | --- | --- |
| 1 | Device A | Open **https://perigon-test.deadletter.workers.dev**, tap **Ask**, and fill in an item, a price and four digits such as `0142` | A link to send to the seller |
| 2 | Phone | Open the link, tap **Film it** and type the same four digits | A new code, good for 10 minutes |
| 3 | Phone | Write the code on paper, lay it beside the item, film for 8 seconds and send | "Sent" |
| 4 | Device A | Watch the film and type the code you see | **Unknown**: the film is fresh, but nobody knows who made it |
| 5 | Both | Do it again, but give **different** digits on the phone | **Stop**. The film never shows |

### Test it with Test Pi

You need Pi Browser and a Pi wallet switched to **Testnet** with some Test Pi. Open **https://perigontest2559.pinet.com**.

1. Tap **Sell**, sign in with Pi, name your shop and put an item on the market.
2. Tap **Me**, then **Get the blue tick**. It costs 1 test Pi for 30 days.
3. From another device, open your item, tap **I want this** and offer a price. Accept it under **Deals**.

The Mainnet app is at **https://perigon7558.pinet.com** in Pi Browser. **Payments there use real Pi:** the blue tick costs 1 Pi and can't be sent back. Looking, buying and posting one item at a time are free.

---

## Contents

- [Overview](#overview)
- [How it works](#how-it-works)
- [What it stops, and what it does not](#what-it-stops-and-what-it-does-not)
- [What is tested](#what-is-tested)
- [Architecture](#architecture)
- [Pi integration](#pi-integration)
- [Technology stack](#technology-stack)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [HTTP and WebSocket reference](#http-and-websocket-reference)
- [Development and validation](#development-and-validation)
- [Deployment](#deployment)
- [Repository structure](#repository-structure)
- [Data handling](#data-handling)
- [Known limits](#known-limits)
- [Contributing](#contributing)
- [License](#license)
- [Third-party notices](#third-party-notices)

## Overview

A stolen photo costs a cheat nothing. The buyer sees a nice picture, sends Pi, and Pi can't be called back. Perigon takes the photo away: an item can only be shown by filming it, now, with a code that did not exist ten minutes ago.

| Capability | What it does |
| --- | --- |
| Filmed market | Every item is filmed in the app, with a new code beside it. It leaves 24 hours after filming |
| Ask for proof | For a seller you met in a chat app. You send a link, they film the item for you. They need no app and no sign-in |
| The match | You type the last 4 digits you see in your chat. The seller types their own. If they differ, the film never shows |
| Three answers | **Stop**, **Unknown** or **Known**, each with its reasons in plain words and the worst news first |
| Blue tick | 1 Pi for 30 days, from a Pi wallet. It gives ten items at a time instead of one, and a tick beside the seller's name |
| Deal note | Both people agree on the item, the price and the day. Only then does each see how to reach the other |
| Record | Finished and unfinished deals stay beside the seller's name |
| Reports | Two reports hide an item until someone looks at it. An account that breaks the rules can be closed |

All prices are in Pi. Buyers never pay Perigon and never sign in. **Perigon never holds anyone's money.**

The name: a perigon is one full circle, exactly 2π. On the market a full circle is one day. In a deal, its two halves are the two people.

## How it works

**On the market**

1. **Describe.** The seller signs in with Pi and types what it is, the price and the town.
2. **Write.** The app gives a new four-character code. The seller writes it on paper and lays it beside the item.
3. **Film.** Eight seconds: the front, the side, then close to the paper. There is no upload button.
4. **Look.** Buyers compare the code on the page with the code on the paper.
5. **Agree.** A buyer offers a price and a day. The seller accepts, and each sees how to reach the other.
6. **Finish.** They pay each other directly. Both tap **Done**, and one day later the deal joins the seller's record.

**Asking for proof**

1. The buyer says what they are buying, types the last 4 digits from the chat, and picks something to do, such as "put a spoon beside it".
2. The seller opens the link, types their own last 4 digits, gets the code and films.
3. The buyer is never told the code. They type what they see on the paper, and the server compares.
4. The film opens only on the device that asked for it.

## What it stops, and what it does not

| Trick | What happens |
| --- | --- |
| A photo or an old film from the internet | It has no code, or the wrong one: **Stop** |
| A film the cheat got for another buyer | Wrong code: **Stop** |
| Your link is passed to an honest seller who really has the item | The 4 digits differ: **Stop**, and the film never shows |
| Someone sends you their old Perigon answer | "This was made for someone else" |
| Starting again to lose a bad record | The record follows the Pi username and wallet, not the app's user number |
| Fake deals with one friend | One buyer counts once in 90 days, and buyers with a tick are counted apart |

**Not stopped.** A skilled person who edits the right code into a moving film within 10 minutes can still get past the check. So can a cheat who talks a buyer into typing a code the buyer does not see. A film also can't prove that an item works or will arrive. That is why the app says **pay when it arrives** when it does not know the seller.

The tests include tricks that work, so nobody forgets them.

## What is tested

State on 28 December 2026.

| Part | Result |
| --- | --- |
| Rules | 35 tests pass, many of them written as cheats |
| Payment rules | 14 tests pass: wrong payer, wrong amount, wrong network, repeated reports |
| Cheat script against a running server | 14 of 14 lines as expected on a computer. On the online test site one line once differed: over a slow connection, ready-made pictures sent all at once looked like filming. The code check still refused them |
| Film with the right code edited in | **Accepted every time.** This is the known gap described above |
| Real pages, two separate browsers, drawn camera | Asking, filming, the market, deals, reports and closing an account pass on phone and computer sizes |
| Filming on a real phone | Works in Pi Browser on an iPhone. Films were 1.7 to 2.5 MB |
| Test Pi payment | Made in Pi Browser on an iPhone. Pi and the public chain named the same paying wallet |
| Real Pi payment | Switched on. No real payment has been made yet |
| Android phones, and filming inside chat apps | Not tested by us yet |

## Architecture

```mermaid
flowchart LR
    Seller["Seller's phone<br/>camera"] -- "about 50 pictures<br/>over WebSocket" --> Worker["Cloudflare Worker"]
    Buyer["Buyer's browser"] <-- "HTTPS" --> Worker
    Worker --> Check[("Check<br/>one per film or deal")]
    Worker --> Book[("Book<br/>accounts and market")]
    Worker --> Pay[("Payments<br/>one per payment")]
    Worker --> Meter[("Meter<br/>daily limits")]
    Check -- "put on the market" --> Book
    Pay -- "blue tick" --> Book
    Pay <--> Pi["Pi Platform API"]
    Pay -- "read the transaction" --> Chain["Pi's public chain"]
```

| Part | Responsibility |
| --- | --- |
| **Worker** | Serves the screens, checks Pi sign-in and passes each request to the right object |
| **Check** | Holds one request, item or order: the code, the film and the deal note. It deletes itself on time |
| **Book** | Holds accounts, blue ticks, market items, records and reports |
| **Payments** | Holds one payment and handles one step at a time |
| **Meter** | Counts films and requests per day, so a busy day cannot run up a bill |

**Choices that matter**

- **No upload, anywhere.** The server gives the code first and stamps every picture as it arrives. No address accepts a finished film.
- **The code is made late.** It appears only when the seller has typed their number, because chat apps open links by themselves to draw a preview.
- **The rules are one file.** [`rules.js`](rules/rules.js) has no network and no storage, so every cheat can be a test.
- **Honest words.** A tick says "Paid with a Pi wallet". It does not claim that anyone's identity was checked.
- **No video file.** A film is about 50 small pictures without sound, played like a flipbook. It works the same on every phone.

## Pi integration

| Pi feature | How Perigon uses it | Code |
| --- | --- | --- |
| Sign-in | Sellers only. The server confirms every access token with Pi's `/v2/me` | [`index.js`](app/src/index.js) |
| User-to-app payment | The blue tick: 1 Pi for 30 days | [`pi.js`](app/public/pi.js), [`pay.js`](app/src/pay.js) |
| Public chain | The transaction must name the same payer, amount and receiver as Pi's own record | [`till.js`](app/src/till.js), [`rules.js`](rules/rules.js) |
| Unfinished payments | Finished the next time the person signs in | [`pi.js`](app/public/pi.js) |
| PiNet | Opens the app inside Pi Browser | [`wrangler.live.jsonc`](app/wrangler.live.jsonc) |

```mermaid
sequenceDiagram
    participant P as Seller's phone
    participant S as Perigon server
    participant Pi as Pi Platform
    participant C as Pi's public chain
    P->>Pi: Create payment of 1 Pi
    P->>S: Approve this payment
    S->>Pi: Read the payment
    Note over S: Check payer, amount and network
    S->>Pi: Approve
    P->>Pi: Seller approves in the wallet
    P->>S: Here is the transaction
    S->>Pi: Complete, then read it again
    S->>C: Read the same transaction
    Note over S: Both must agree on payer, amount and receiver
    S-->>P: Blue tick for 30 days
```

The server decides from the answers of Pi and the chain, and never trusts the phone.

- **Counted once.** Reporting the same payment again changes nothing.
- **One wallet, one account.** A wallet that already stands behind one username can't stand behind another.
- **Buyers never meet Pi sign-in.** Their pages work in any browser.

## Technology stack

| Area | Technology |
| --- | --- |
| Screens | Plain JavaScript, HTML and CSS, with no framework or build step |
| Camera | `getUserMedia` and a canvas: 480 px JPEG pictures, 6 a second |
| Live connection | WebSockets |
| Server | Cloudflare Workers |
| Storage | Durable Objects with SQLite, deleted by alarms |
| Sign-in and payment | Pi SDK 2.0, the Pi Platform API and Pi's public chain |
| Samples and icons | Drawn in code, with Lucide line icons |
| Tests | Node.js test runner, and Chrome driven without a test framework |

The app has no runtime packages. The only development package is Wrangler, Cloudflare's own tool.

## Getting started

### Requirements

- **Node.js 22.19** or newer, with npm
- Git

### Install and check

```sh
git clone https://github.com/ELLA0VICTOR/perigon.git
cd perigon/app
npm ci
npm test
```

The tests are free and need no keys. You should see `pass 49` and `fail 0`.

### Run it

```sh
npm run dev
```

Open the address it prints, usually **http://localhost:8787**. The market, the samples and **Ask for proof** work straight away, with your computer's own camera.

Selling and the blue tick need Pi. To try those screens without real Pi, see [Development and validation](#development-and-validation).

## Configuration

**Secrets** go in `.dev.vars` on your computer, and in Cloudflare secrets online. Copy [`.dev.vars.example`](app/.dev.vars.example) to start.

| Name | Purpose |
| --- | --- |
| `PI_NETWORK_API_KEY` | Checks sign-in, and approves and completes payments. Without it, both are switched off |
| `VALIDATION_KEY` | Proves to Pi that you own the web address |
| `ADMIN_KEY` | Any long random text. Protects the test log and scrambles internet addresses before they are counted |
| `OWNER` | The Pi username that may open the Reports page |

**Settings** are in [`wrangler.jsonc`](app/wrangler.jsonc) for Testnet and [`wrangler.live.jsonc`](app/wrangler.live.jsonc) for Mainnet.

| Name | Testnet | Mainnet | Purpose |
| --- | --- | --- | --- |
| `PI_NETWORK` | `testnet` | `mainnet` | The Pi network a payment must come from |
| `CHAIN` | Testnet address | Mainnet address | Pi's public chain |
| `PI_PAGE` | PiNet address | PiNet address | Where the app opens in Pi Browser |
| `FILMS_PER_DAY` | `250` | `250` | Films per day for the whole app |
| `ASKS_PER_DAY` | `1000` | `1000` | Requests per day for the whole app |
| `ASKS_PER_PHONE` | `10` | `10` | Requests per day from one browser |
| `ASKS_PER_NET` | `300` | `300` | Requests per day from one internet connection |
| `NOTES` | `yes` | `no` | Test tools at `/lab` and the test log |

Prices, times and limits of the market itself are constants in [`rules.js`](rules/rules.js).

## HTTP and WebSocket reference

| Route | Who | Purpose |
| --- | --- | --- |
| `GET /api/config` | Anyone | Price, network and whether payments are on |
| `POST /api/market` | Anyone | Lists the items on the market now |
| `POST /api/items` | Seller | Starts a new item |
| `POST /api/items/:id` | Anyone | Reads one item |
| `POST /api/items/:id/publish`, `/remove` | Seller | Puts the filmed item on the market, or takes it down |
| `POST /api/items/:id/want`, `/report` | Anyone | Makes an offer, or reports the item |
| `POST /api/checks` | Anyone | Asks a seller for proof and returns two private links |
| `POST /api/checks/:id/open`, `/claim`, `/fresh`, `/decline`, `/send` | The seller of that link | Opens the request, gets a code, asks for a new one, refuses or sends the film |
| `POST /api/checks/:id/view`, `/read` | The buyer who asked | Looks for the answer, and sends the code they saw |
| `POST /api/checks/:id/deal` | The two people | Writes, accepts and finishes the deal note |
| `GET /ws/check/:id` | The seller of that link | Receives the film, picture by picture |
| `POST /api/sellers/:name` | Anyone | A seller's public page |
| `POST /api/me`, `/api/me/…` | Seller | Details, another browser, sign out, delete |
| `POST /api/owner` | Owner | Reports and closed accounts |
| `POST /api/pi/enter`, `/approve` | Pi sign-in | Signs in, and approves a payment |
| `POST /api/pi/complete` | No sign-in | Finishes a payment that Pi itself confirms, for the person who made it |
| `GET /validation-key.txt` | Anyone | Proves ownership of the address to Pi |

Requests from other websites are refused.

## Development and validation

| Command, from `app/` | Purpose |
| --- | --- |
| `npm test` | Runs the market, film, record and payment rules, with every cheat |
| `npm run dev` | Runs the app on your computer |
| `node test/attack.mjs http://localhost:8787` | Tries 14 groups of cheats against a running server |
| `node test/journey.mjs http://localhost:8787 [folder]` | A buyer and a seller use the real pages in separate Chrome windows. Saves pictures to the folder |

The browser stories expect Chrome at its usual place on Windows. The path is at the top of [`chrome.mjs`](app/test/chrome.mjs).

**To try selling and paying without Pi,** start the pretend Pi and point the app to it. The pretend Pi only works on your own computer.

```sh
node test/pretend-pi.mjs 8799

# In a second terminal
npx wrangler dev --port 8821 --var PI_API:http://127.0.0.1:8799 --var CHAIN:http://127.0.0.1:8799 --var PI_NETWORK_API_KEY:pretend --var OWNER:bossabc --var ASKS_PER_PHONE:100

# In a third terminal. PI=1 adds the stories that need Pi
PI=1 node test/journey.mjs http://127.0.0.1:8821
```

Run the cheat script on its own. When other tests share the computer, its timing can change.

## Deployment

Testnet and Mainnet are two separate Workers with separate storage. Each needs its own Pi app, web address and secrets.

```sh
cd app

# Testnet
npx wrangler deploy
npx wrangler secret put PI_NETWORK_API_KEY
npx wrangler secret put VALIDATION_KEY
npx wrangler secret put ADMIN_KEY
npx wrangler secret put OWNER

# Mainnet: the same commands with this added
npx wrangler deploy -c wrangler.live.jsonc
```

Change `name` and `PI_PAGE` in both settings files to your own before you deploy.

## Repository structure

```text
perigon/
├── app/
│   ├── public/
│   │   ├── index.html        The one page behind every screen
│   │   ├── app.js            Decides which screen to show
│   │   ├── market.js         Market, day wheel, item page, offers and reports
│   │   ├── buyer.js          Asking for proof, the check and the answer
│   │   ├── answer.js         The seller's side of a request
│   │   ├── film.js           Camera, guidance and sending the pictures
│   │   ├── deal.js           The deal note
│   │   ├── me.js             Seller account, blue tick and public page
│   │   ├── owner.js          Reports and closed accounts
│   │   ├── pi.js             Pi sign-in and payment
│   │   ├── scene.js          The drawn samples
│   │   ├── privacy.html      Privacy page
│   │   ├── terms.html        Terms and contact
│   │   └── font/             Font and its licence
│   ├── src/
│   │   ├── index.js          Routes, limits and Pi sign-in checks
│   │   ├── check.js          One film, request or deal
│   │   ├── book.js           Accounts, market, records and reports
│   │   ├── pay.js            Payment rules and the Pi Platform client
│   │   ├── till.js           Payment records and the public chain
│   │   ├── words.js          Refused words, links and phone numbers
│   │   ├── meter.js          Daily limits
│   │   └── lab.js, film.js   Test tools, off on Mainnet
│   ├── test/                 Payment tests, cheat script and browser stories
│   ├── wrangler.jsonc        Testnet settings
│   └── wrangler.live.jsonc   Mainnet settings
├── rules/
│   ├── rules.js              Every rule of the market, in one file
│   └── attacks.test.js       The cheats
├── media/                    Pictures for this page
└── LICENSE
```

## Data handling

- **Market films** are public and are deleted 24 hours after filming.
- **Private films** open only for the buyer who asked, and are deleted after 7 days.
- **An agreed deal** keeps two pictures for 30 days. The note goes 30 days after both tap Done, or after 12 months.
- **Phone numbers** given for the match are cut to the last 4 digits.
- **Payment records** keep the Pi username, app user ID, wallet, payment number and transaction number.
- **Films have no sound,** and the app asks people to film the item only.
- **Internet addresses** are never stored. A scrambled form counts requests for about two days.
- **Buyers** never sign in.

Read the full [privacy page](https://perigon.deadletter.workers.dev/privacy) and [terms](https://perigon.deadletter.workers.dev/terms).

## Known limits

- A skilled editor can still fake a film. See [what it does not stop](#what-it-stops-and-what-it-does-not).
- Two false reports can hide a good item until the owner looks at it.
- A blue tick shows that a Pi wallet paid. It does not show who a person is or that they are honest.
- Perigon can't return a payment or promise a delivery. The two people pay each other directly.
- The whole app takes 250 films a day, because it runs on a free plan.
- Some chat apps open links in their own small browser, where the camera may be blocked. The page then offers to copy the link for Chrome or Safari.
- The list of refused words is short and mostly English.

## Contributing

1. Create a branch for your change.
2. Put every decision about films, records and payments in `rules/rules.js`.
3. Add the cheat as a test before you add the rule that stops it.
4. Run `npm test` before you open a pull request.
5. Keep keys, films of real people and `.dev.vars` out of the repository.

## License

Perigon is released under the [MIT License](LICENSE).

Copyright © 2026 Perigon contributors.

## Third-party notices

- [Instrument Sans](app/public/font/LICENSE-instrument-sans.txt), under the SIL Open Font License.
- [Lucide](app/public/LICENSE-lucide.txt) icons, ISC licence.
- Perigon is an independent project. Pi Network does not run or endorse it.
