# [1.7.0](https://github.com/exodus-international/translator-helper/compare/v1.6.5...v1.7.0) (2026-12-29)


### Bug Fixes

* **admin:** keep the page when paging through the user list ([#369](https://github.com/exodus-international/translator-helper/issues/369)) ([2ad0be3](https://github.com/exodus-international/translator-helper/commit/2ad0be3923ef07e3517fc85714d3ceb376e91af5)), closes [#178](https://github.com/exodus-international/translator-helper/issues/178)
* **deploy:** let language managers deploy from the editor ([2f3267e](https://github.com/exodus-international/translator-helper/commit/2f3267e3fbe03da81ef5ae503141141968b7e763)), closes [#249](https://github.com/exodus-international/translator-helper/issues/249)
* **errors:** say why a status change or standard translation was refused ([#365](https://github.com/exodus-international/translator-helper/issues/365)) ([8bcb353](https://github.com/exodus-international/translator-helper/commit/8bcb35354febb83e7a6a6d8325c834722b182032)), closes [#373](https://github.com/exodus-international/translator-helper/issues/373)
* **errors:** show why an action was refused, and log who was refused ([#364](https://github.com/exodus-international/translator-helper/issues/364)) ([cf4600b](https://github.com/exodus-international/translator-helper/commit/cf4600bd329709bb7d56fddfaea2fd8cd9404b11))
* **standard-translations:** find standard texts when lines shift ([#372](https://github.com/exodus-international/translator-helper/issues/372)) ([8b56eb8](https://github.com/exodus-international/translator-helper/commit/8b56eb8247b72350c7dfd140f738d74b63c4a6aa))


### Features

* **standard-translations:** add a team dictionary of standard translations ([#339](https://github.com/exodus-international/translator-helper/issues/339)) ([56fef2a](https://github.com/exodus-international/translator-helper/commit/56fef2a2427fda6c1e6460ddc66711584f7d55fd))
* **standard-translations:** highlight and apply standard translations in the editor ([#347](https://github.com/exodus-international/translator-helper/issues/347)) ([2ff8034](https://github.com/exodus-international/translator-helper/commit/2ff8034efd9c15369d2bcdb33bd7be4bd21c0850))
* **standard-translations:** use the team's standard translations in AI translation ([#345](https://github.com/exodus-international/translator-helper/issues/345)) ([54dc8d4](https://github.com/exodus-international/translator-helper/commit/54dc8d4e8fda493fee667b0df2136de021ca2bc5))
## [1.6.5](https://github.com/exodus-international/translator-helper/compare/v1.6.4...v1.6.5) (2026-12-21)


### Bug Fixes

* **bible:** merge duplicate chapters and add UTT catalog entry ([#335](https://github.com/exodus-international/translator-helper/issues/335)) ([cd2c8ed](https://github.com/exodus-international/translator-helper/commit/cd2c8edf813943ca374d68f92e25dc115c2ed0b5))
* **bible:** resolve Ukrainian book names and citations ([#333](https://github.com/exodus-international/translator-helper/issues/333)) ([ccf971b](https://github.com/exodus-international/translator-helper/commit/ccf971b7ec1fb66a7ccb01d8523e47c72a8684ec))
* **feedback:** report bugs from the page's own origin ([#336](https://github.com/exodus-international/translator-helper/issues/336)) ([4a2996e](https://github.com/exodus-international/translator-helper/commit/4a2996ec3f56ddd623899eb4b5c16ce8dc9bb7ab)), closes [#243](https://github.com/exodus-international/translator-helper/issues/243)
## [1.6.4](https://github.com/exodus-international/translator-helper/compare/v1.6.3...v1.6.4) (2026-12-07)


### Bug Fixes

* **scripture:** set a filled reading on the lines of the source ([#355](https://github.com/exodus-international/translator-helper/issues/355)) ([af7652d](https://github.com/exodus-international/translator-helper/commit/af7652df3b3b3e9c173eff58bc50cd5726396be7)), closes [#354](https://github.com/exodus-international/translator-helper/issues/354)
## [1.6.3](https://github.com/exodus-international/translator-helper/compare/v1.6.2...v1.6.3) (2026-12-04)


### Bug Fixes

* **bible:** charge a chapter RSV-CE lacks by the target's own count before reading it ([08ab00c](https://github.com/exodus-international/translator-helper/commit/08ab00c6cbc22455b5df7eba3edcfbc606536cd9))
* **bible:** charge the verse budget before reading chapters in the target numbering ([37a8fac](https://github.com/exodus-international/translator-helper/commit/37a8fac8816140f1aacc6a04b781765aeb4c90ab))
* **bible:** keep a part of a verse cited alone apart from the range before it ([717198f](https://github.com/exodus-international/translator-helper/commit/717198f4992986b348db917cc593ad36eb0d93c8))
* **bible:** render a range between two parts of one verse in full ([23d49b6](https://github.com/exodus-international/translator-helper/commit/23d49b6070a45841d66e63a1cfe4fff760e257cd))
* **scripture:** break a psalm at every poetic line, as the source does ([937db0a](https://github.com/exodus-international/translator-helper/commit/937db0a5b023fb002a509f81ca04dd267daddcee))
* **scripture:** check a verse_tag against the day's only reading even when it is another passage ([0e11187](https://github.com/exodus-international/translator-helper/commit/0e11187ebd353731ae164bb90b25b2a475f8c74b))
* **scripture:** compare a translation's verse_tag with the reading the source chose, not the one it rejected ([9e68268](https://github.com/exodus-international/translator-helper/commit/9e6826847557eb7fc3bb79f376260bf35542a7d1))
* **scripture:** find citations written with a Slovak verse_tag's book name, as the app writes it ([12c03dc](https://github.com/exodus-international/translator-helper/commit/12c03dc99b120cb4868d66d625c79e7ea6370b5c))
* **scripture:** leave a citation the two numberings read apart for a person, whatever its notation, and show its other reading ([692c02e](https://github.com/exodus-international/translator-helper/commit/692c02e90c57e357fda2f55f01820dca4805762d))
* **scripture:** read a source citation only the target numbering can make as that reading, quoted or not ([5dfbdc1](https://github.com/exodus-international/translator-helper/commit/5dfbdc1f8cb29a8088a9899640b137f97d6a49aa))
* **scripture:** read lectionary numbering, verse tags and readings as the target languages write them ([e741222](https://github.com/exodus-international/translator-helper/commit/e74122232ffa9055c60ac363c2fc84aa10f75b9e))
## [1.6.2](https://github.com/exodus-international/translator-helper/compare/v1.6.1...v1.6.2) (2026-11-29)


### Bug Fixes

* **scripture:** set filled Bible readings like the source reading (EXODUS-83) ([#343](https://github.com/exodus-international/translator-helper/issues/343)) ([d49a914](https://github.com/exodus-international/translator-helper/commit/d49a914de9dd7464ce52469b8889aaa05c135ab9))
* **suggestions:** apply the wording the reviewer typed, on the words it was made on ([#344](https://github.com/exodus-international/translator-helper/issues/344)) ([d35db5d](https://github.com/exodus-international/translator-helper/commit/d35db5d08b1ba103a7fe20187a7ad18a14374f87))
## [1.6.1](https://github.com/exodus-international/translator-helper/compare/v1.6.0...v1.6.1) (2026-11-27)


### Bug Fixes

* **bible:** call the Responses endpoint so the chat works on gpt-6 ([#340](https://github.com/exodus-international/translator-helper/issues/340)) ([587ef2e](https://github.com/exodus-international/translator-helper/commit/587ef2e1af9593f3c40a3e533a744cd505e1e801))
# [1.6.0](https://github.com/exodus-international/translator-helper/compare/v1.5.0...v1.6.0) (2026-11-24)


### Bug Fixes

* **auth:** reject control characters in the post-login redirect path ([#319](https://github.com/exodus-international/translator-helper/issues/319)) ([f713498](https://github.com/exodus-international/translator-helper/commit/f713498f64a62093570cae5021223189aefc3fbe))
* **bible:** address review of the Bible port ([59b6989](https://github.com/exodus-international/translator-helper/commit/59b6989efc607828fcafaaa2d5ad668459fc5a25))
* **bible:** cap request bodies by the bytes read, not the Content-Length header ([313e1cf](https://github.com/exodus-international/translator-helper/commit/313e1cf3dedfcd19345a36d0b2bf42b06f74fb54))
* **bible:** cap verses per reference and per request ([57ae037](https://github.com/exodus-international/translator-helper/commit/57ae037de758ab4908452ea414b1f01e16594272))
* **bible:** charge one verse budget across a reference's parts and a request's references ([16149b9](https://github.com/exodus-international/translator-helper/commit/16149b934e13861ef1fba51c997822146d985167))
* **bible:** check a translation's reading when its verse_tag is empty ([69e1f6e](https://github.com/exodus-international/translator-helper/commit/69e1f6ec79b209322e7134bfe5df124fc97a7931))
* **bible:** check verse_tag against the day's main reading, whatever its heading says ([22ff147](https://github.com/exodus-international/translator-helper/commit/22ff14754893c825f5aafe8ca33096f073bc8c78))
* **bible:** count a book's chapters by its highest chapter, so chapters after a gap can be read ([5ed9421](https://github.com/exodus-international/translator-helper/commit/5ed9421afe12584e7d91af09903e546ceb544806))
* **bible:** detect single-chapter citations and spaced verse lists ([082f789](https://github.com/exodus-international/translator-helper/commit/082f7890036e9a7b0901aecebe79b99039b32eab))
* **bible:** drop the admin tab scrollbar and a filter that hides nothing ([0db18d5](https://github.com/exodus-international/translator-helper/commit/0db18d50c6ca5383ccae87f308ac21ae81380304))
* **bible:** fill a quotation from the Bible only when it quotes the whole passage ([a92cbb5](https://github.com/exodus-international/translator-helper/commit/a92cbb5044859ca21649401d4cc5cf7c9cd5d9b5))
* **bible:** fill a quotation of a whole cited passage from the Bible, and flag partial ones ([7576016](https://github.com/exodus-international/translator-helper/commit/75760168469a2a6131a506556caefd6085df9ee2))
* **bible:** import a Bible outside the catalog with only its name ([bab9be7](https://github.com/exodus-international/translator-helper/commit/bab9be76d5b17317864db4185c99a69053ee27b9))
* **bible:** keep quoted document text and chat questions out of session replays ([3659190](https://github.com/exodus-international/translator-helper/commit/36591902502029c17cf731e79c4f14b6adb3bda0))
* **bible:** keep the language-name helper private ([16d1b1b](https://github.com/exodus-international/translator-helper/commit/16d1b1baaf39bccffde78e07300330e45c2c8ea1))
* **bible:** run imports and default changes one at a time, so a language keeps one source and one default ([6835ef2](https://github.com/exodus-international/translator-helper/commit/6835ef2c7429549ade608a0c324ae81bd0410a57))
* **bible:** say when citations could not be checked, with a retry, instead of reporting them official ([2f7cd6d](https://github.com/exodus-international/translator-helper/commit/2f7cd6db4971d824ee92070b5746e52bbb08e2e0))
* **bible:** underline a citation in amber when the document's own Bible cannot supply it ([5503b8b](https://github.com/exodus-international/translator-helper/commit/5503b8bd978ed2f0b0cf4cd1cacf982aebf275bf))
* **deploy:** show the merge outcome in the activity log and never lose a concurrent merge ([74d1382](https://github.com/exodus-international/translator-helper/commit/74d1382d01828e1be0b45ed9a6298febbd145cd5))
* **deps:** upgrade next 16.4.1 to 16.4.6 for a security advisory ([#324](https://github.com/exodus-international/translator-helper/issues/324)) ([9ad41f8](https://github.com/exodus-international/translator-helper/commit/9ad41f861616613381fc67135f45222eb9b16e64))
* **deps:** upgrade next, sentry, better-auth, dompurify and nodemailer for security advisories ([#321](https://github.com/exodus-international/translator-helper/issues/321)) ([3dfa942](https://github.com/exodus-international/translator-helper/commit/3dfa9428128ce16fa2631f88f236d3080b42c4c4))
* **editor:** keep the mobile suggestion sheet above the iOS keyboard ([4ca9ad5](https://github.com/exodus-international/translator-helper/commit/4ca9ad5c335a0b845124877cebb791f57040b225))
* **editor:** let the feedback window be dragged off the text ([e7d55ea](https://github.com/exodus-international/translator-helper/commit/e7d55ead098f26d66f1b30a2a713bfb259688f99))
* **lint:** accept a frontmatter key the source has ([b936a50](https://github.com/exodus-international/translator-helper/commit/b936a50a7995640ba51e5a48820ecdece8ffd5ff))
* neutralise CSV formulas and trust localhost only outside production ([#316](https://github.com/exodus-international/translator-helper/issues/316)) ([39867d5](https://github.com/exodus-international/translator-helper/commit/39867d5f425d25fe87bf012ef66a723a59f02f2d))
* **review:** touch-sized status, assignment, deadline and workflow controls in the document panel on phones ([7ee6f08](https://github.com/exodus-international/translator-helper/commit/7ee6f081a9626464760cf6bdf148f2c6e84b0f4f))
* **review:** touch-sized thread actions and reply input on phones ([03e58ea](https://github.com/exodus-international/translator-helper/commit/03e58eada36fd03caa69194b3edab118055b17fc))
* **security:** gate suggestion replies, edits and label toggles by team; validate suggestion filters ([#317](https://github.com/exodus-international/translator-helper/issues/317)) ([138e923](https://github.com/exodus-international/translator-helper/commit/138e923f4e050359b8475f6e9c8512f0e2fdf572))
* **security:** gate version edits, deletes and deploys on membership and status ([#320](https://github.com/exodus-international/translator-helper/issues/320)) ([f00c79e](https://github.com/exodus-international/translator-helper/commit/f00c79eb1882d39712a15e3dd503870f3e92d6f0))
* **source-project:** make slug and repository directory admin-only and reject . and .. segments ([#318](https://github.com/exodus-international/translator-helper/issues/318)) ([a032f2d](https://github.com/exodus-international/translator-helper/commit/a032f2d7c18fb6c79e75f04602d5e79274db8d05))
* **test:** run test files whose path contains brackets ([#304](https://github.com/exodus-international/translator-helper/issues/304)) ([b0be21c](https://github.com/exodus-international/translator-helper/commit/b0be21c2e497cb4a02dfc0cb22032abf82654afc))
* **threads:** typing a reply no longer jumps to the passage and closes the sheet ([6fc428c](https://github.com/exodus-international/translator-helper/commit/6fc428c7caa991cf48cc67c879a35efa8dcb819c))
* **viewer:** tapping a thread from Live or Audio text switches to the editor first ([b9907f9](https://github.com/exodus-international/translator-helper/commit/b9907f9f3534d17eae6d51abfafac71e30283e18))


### Features

* **bible:** admin pages to import Bibles and review their versification ([d2cc3bf](https://github.com/exodus-international/translator-helper/commit/d2cc3bf7e5b32a99813c97f4d50bb43ea2786dba))
* **bible:** Bible assistant chat that answers with the official text ([b9f6c59](https://github.com/exodus-international/translator-helper/commit/b9f6c594cecc6037641be4faac5d691e6f8b43de))
* **bible:** check and replace Scripture citations in the editor ([7e70e2b](https://github.com/exodus-international/translator-helper/commit/7e70e2b03c5d8c4711f0020a39b8a0cd74c432b5))
* **bible:** find a reading with no verse_tag by its text ([3037d64](https://github.com/exodus-international/translator-helper/commit/3037d64860df3c1d66342b0f4d150939b115efd1))
* **bible:** in-app Bible with import, versification and passage resolver ([c098f1b](https://github.com/exodus-international/translator-helper/commit/c098f1b7c0cb4b27be051cb23642247a0d2d6f2c))
* **bible:** open the chat in the Bible of the user's own language ([54ab9d9](https://github.com/exodus-international/translator-helper/commit/54ab9d98ea5acd99e5537d078a6ee776fd23b8f7))
* **deploy:** merge the pull request on deploy when GITHUB_MERGE_ON_DEPLOY is set ([afcd871](https://github.com/exodus-international/translator-helper/commit/afcd871ce0a2c70c7f4f2a9ef472fdfd6e5b8af9))
* **review:** dock selection actions and open the suggestion form as a bottom sheet on phones ([3b89444](https://github.com/exodus-international/translator-helper/commit/3b89444c870ad79114d30fa07532df238d4efe5e))
* **review:** one-tap comments button with open count and a pane header that fits on phones ([9cd629d](https://github.com/exodus-international/translator-helper/commit/9cd629d6fc13a1a90d923d5cfdc59af2168265cc))
* **translation:** Scripture comes from the Bible API, not the model ([f0d08bc](https://github.com/exodus-international/translator-helper/commit/f0d08bcf526ef042279e5f73f82247d6a776b1c1))
# [1.5.0](https://github.com/exodus-international/translator-helper/compare/v1.4.2...v1.5.0) (2026-10-28)


### Bug Fixes

* **auth:** re-issue the session cookie when the session is renewed ([#277](https://github.com/exodus-international/translator-helper/issues/277)) ([35f15c6](https://github.com/exodus-international/translator-helper/commit/35f15c6b60460f0c6c67ec74c7ec8f6c6d8b549d))
* **auth:** send expired-session server actions to login and keep unsaved text ([#276](https://github.com/exodus-international/translator-helper/issues/276)) ([06cc0f4](https://github.com/exodus-international/translator-helper/commit/06cc0f40cf58457d59b94c5a175702b0a64de504))
* **editor:** offer "Start translation" on a document that is Not Started ([#272](https://github.com/exodus-international/translator-helper/issues/272)) ([0266d36](https://github.com/exodus-international/translator-helper/commit/0266d36a6e7bf15e6c72887841388700ce4e9df4))
* **release:** read the bumped version from package.json ([#308](https://github.com/exodus-international/translator-helper/issues/308)) ([768e078](https://github.com/exodus-international/translator-helper/commit/768e078e1edce51fc988d37186bdf91ce19d9c68))
* return stale-state conflicts from suggestion and status actions ([#274](https://github.com/exodus-international/translator-helper/issues/274)) ([4a493a9](https://github.com/exodus-international/translator-helper/commit/4a493a9a83c8fdde571b2d7a7bd2907c9f52ee42))
* **status:** let anyone on the language team move a version ([#275](https://github.com/exodus-international/translator-helper/issues/275)) ([df425dc](https://github.com/exodus-international/translator-helper/commit/df425dc132d6d69e161eb61ae2a18deb2424595f))


### Features

* **audio:** per-language 48 kHz output quality ([#305](https://github.com/exodus-international/translator-helper/issues/305)) ([1be408d](https://github.com/exodus-international/translator-helper/commit/1be408d94fd0b1a510d1330dcbab2cbaa5f8e29b)), closes [#297](https://github.com/exodus-international/translator-helper/issues/297)
* **audio:** per-language sentence and comma pauses ([#303](https://github.com/exodus-international/translator-helper/issues/303)) ([1449a4f](https://github.com/exodus-international/translator-helper/commit/1449a4f2a148bf16cc6d9f99cfee74b8e3c41b14)), closes [#296](https://github.com/exodus-international/translator-helper/issues/296)
* **audio:** per-language speaking rate and pitch ([#301](https://github.com/exodus-international/translator-helper/issues/301)) ([dd9f3aa](https://github.com/exodus-international/translator-helper/commit/dd9f3aa15a92374d48e81d7ad4cafb6945342834)), closes [#295](https://github.com/exodus-international/translator-helper/issues/295) [#295](https://github.com/exodus-international/translator-helper/issues/295)
* **audio:** preview narration settings in the Audio card ([#306](https://github.com/exodus-international/translator-helper/issues/306)) ([a130229](https://github.com/exodus-international/translator-helper/commit/a13022919ed467614c0b53fa4ef5891d1cc89ff8)), closes [#298](https://github.com/exodus-international/translator-helper/issues/298) [#299](https://github.com/exodus-international/translator-helper/issues/299)
## [1.4.2](https://github.com/exodus-international/translator-helper/compare/v1.4.1...v1.4.2) (2026-10-02)


### Bug Fixes

* **editor:** bring back find and replace ([#269](https://github.com/exodus-international/translator-helper/issues/269)) ([d2760b1](https://github.com/exodus-international/translator-helper/commit/d2760b1a3ca3a0d2c137f413540f612837bc5f1e))
## [1.4.1](https://github.com/exodus-international/translator-helper/compare/v1.4.0...v1.4.1) (2026-10-02)


### Bug Fixes

* feedback panel scroll, the dashboard deploy filter and the final approval button ([#267](https://github.com/exodus-international/translator-helper/issues/267)) ([cf67d01](https://github.com/exodus-international/translator-helper/commit/cf67d011f928ed1c38bb11f62496c61911854ac5))
# [1.4.0](https://github.com/exodus-international/translator-helper/compare/v1.3.0...v1.4.0) (2026-09-23)


### Bug Fixes

* **auth:** drop the account.issuer column better-auth never writes ([#201](https://github.com/exodus-international/translator-helper/issues/201)) ([7f87a80](https://github.com/exodus-international/translator-helper/commit/7f87a80d9a8d57c3c145df8d94ea5a168327a366))
* **auth:** forward session cookies from server actions ([#253](https://github.com/exodus-international/translator-helper/issues/253)) ([0a66c79](https://github.com/exodus-international/translator-helper/commit/0a66c790fadda1dbe4019fd8a6e414026eb29219))
* **deploy:** add packages field to pnpm-workspace.yaml ([#203](https://github.com/exodus-international/translator-helper/issues/203)) ([c4ffb9d](https://github.com/exodus-international/translator-helper/commit/c4ffb9d4129f7f85daa378babe3175d2a7e49563))
* **deploy:** replace the Nixpacks install phase so the build can run pnpm 12 ([#205](https://github.com/exodus-international/translator-helper/issues/205)) ([bdbc334](https://github.com/exodus-international/translator-helper/commit/bdbc334c29fc3bf29d40e4107500abf87a7d5c26))
* **deploy:** run pnpm 12.4.1 in the Nixpacks build via self-management ([#204](https://github.com/exodus-international/translator-helper/issues/204)) ([7d37048](https://github.com/exodus-international/translator-helper/commit/7d37048221c929af308f339548aac08eef1cbf5a))
* **documents:** source-document management is admin-only ([#250](https://github.com/exodus-international/translator-helper/issues/250)) ([955f4cd](https://github.com/exodus-international/translator-helper/commit/955f4cdf431efcbaf5458875537f97444c0eadde))
* **editor:** make the document panel collapse, reopen and stay collapsed ([#197](https://github.com/exodus-international/translator-helper/issues/197)) ([8f6bf6c](https://github.com/exodus-international/translator-helper/commit/8f6bf6c1124ce36f0310adb1faba57c51a519096))
* **editor:** override @monaco-editor/loader to 1.7.0 for monaco 0.56 ([#183](https://github.com/exodus-international/translator-helper/issues/183)) ([d5eee91](https://github.com/exodus-international/translator-helper/commit/d5eee91c7d74fc2492511b54ed5be5b330939fac))
* **lint:** read nested frontmatter blocks as one key ([#216](https://github.com/exodus-international/translator-helper/issues/216)) ([5969379](https://github.com/exodus-international/translator-helper/commit/596937924a3c132128123b07848b9159b7671208))
* **lint:** stop rewriting localised scripture citations ([#217](https://github.com/exodus-international/translator-helper/issues/217)) ([7141911](https://github.com/exodus-international/translator-helper/commit/7141911410341f9257d5e7fa624011f106f21b5b))
* preserve existing deadline when reopening assign translator modal ([#191](https://github.com/exodus-international/translator-helper/issues/191)) ([0008023](https://github.com/exodus-international/translator-helper/commit/0008023e06ff8196fadadd696ddfeb0f6402eeb0))
* **projects:** allow underscores in project identifiers ([#223](https://github.com/exodus-international/translator-helper/issues/223)) ([d780d84](https://github.com/exodus-international/translator-helper/commit/d780d84f3158f4896307a0fd7d356922e3377882))
* **sentry:** stop reporting from local dev, gate on NEXT_PUBLIC_SENTRY_DSN ([#207](https://github.com/exodus-international/translator-helper/issues/207)) ([d48f3fe](https://github.com/exodus-international/translator-helper/commit/d48f3fe97e977bf7aac0ff639080c436fe98138c))
* **ui:** keep select popups above the dialog that owns their trigger ([#214](https://github.com/exodus-international/translator-helper/issues/214)) ([eaa3a7a](https://github.com/exodus-international/translator-helper/commit/eaa3a7a5b2b231b3cc524306db74a6f8ea48fa21))


### Features

* **analytics:** tag workflow events with the document, mask replay text ([#229](https://github.com/exodus-international/translator-helper/issues/229)) ([61746e8](https://github.com/exodus-international/translator-helper/commit/61746e8a2689cb38413746452509baaa5d60a150))
* **data-table:** migrate TanStack Table v8 to v9 ([#178](https://github.com/exodus-international/translator-helper/issues/178)) ([cea766e](https://github.com/exodus-international/translator-helper/commit/cea766e9b47d9ed7b87b8b3635ae5f1d67421fa0))
* **demos:** scripted product demos and a demo seed layer ([#261](https://github.com/exodus-international/translator-helper/issues/261)) ([a080c6c](https://github.com/exodus-international/translator-helper/commit/a080c6c48febcdad1c2b7f5ea9eb3efebd423571))
* **deploy:** language managers publish their own language ([#249](https://github.com/exodus-international/translator-helper/issues/249)) ([eca6462](https://github.com/exodus-international/translator-helper/commit/eca6462d80d63e66b2ae1be9b4dab2894fae071d))
* **editor:** a CodeMirror workspace, with the lint inside it ([#209](https://github.com/exodus-international/translator-helper/issues/209)) ([b6a10b8](https://github.com/exodus-international/translator-helper/commit/b6a10b85c48fea3d8e75fa4a8b65e5cd791a0d9e))
* **editor:** better markdown/HTML highlighting, and the QA follow-up ([#219](https://github.com/exodus-international/translator-helper/issues/219)) ([f016700](https://github.com/exodus-international/translator-helper/commit/f0167004910bf867a332698bd89bf5089495c29c))
* **editor:** formatting on the selection, and the source pane's own tabs ([#220](https://github.com/exodus-international/translator-helper/issues/220)) ([c1f0d05](https://github.com/exodus-international/translator-helper/commit/c1f0d0594af5a93957b301508a70de9644038c46))
* **editor:** lint the source pane too, with the same bar and fix-all ([#221](https://github.com/exodus-international/translator-helper/issues/221)) ([460d531](https://github.com/exodus-international/translator-helper/commit/460d531889c789067dccf18ab02ade5b3151a592))
* **editor:** replace Monaco with CodeMirror 6 ([#199](https://github.com/exodus-international/translator-helper/issues/199)) ([1ca1266](https://github.com/exodus-international/translator-helper/commit/1ca12666f26a333908ef418cb9d11c888b3e6fbf))
* **editor:** show the formatted pane as the reading app renders it ([#200](https://github.com/exodus-international/translator-helper/issues/200)) ([d8e2f21](https://github.com/exodus-international/translator-helper/commit/d8e2f21828ab11af86438e1992aef14e65c77742))
* **editor:** the document info panel as the control room ([#210](https://github.com/exodus-international/translator-helper/issues/210)) ([339c10c](https://github.com/exodus-international/translator-helper/commit/339c10cb1f77da632020ebc90e7382e7ae63dfcb))
* **editor:** the same formatting on both editors, and sort_order is a valid key ([#222](https://github.com/exodus-international/translator-helper/issues/222)) ([e1c4f3d](https://github.com/exodus-international/translator-helper/commit/e1c4f3deb613eb4ccc931c6aa2cb8343c3377892))
* **editor:** toolbar that shows what is applied, GFM, copy-all, line alignment ([#244](https://github.com/exodus-international/translator-helper/issues/244)) ([65fef49](https://github.com/exodus-international/translator-helper/commit/65fef49b0056bb2ca5170ba17580e78afa2449d5))
* **instructions:** /instructions replaces /settings, with a live prompt preview ([#174](https://github.com/exodus-international/translator-helper/issues/174), 3/4) ([#232](https://github.com/exodus-international/translator-helper/issues/232)) ([13c0e2b](https://github.com/exodus-international/translator-helper/commit/13c0e2b6dd2aa12f44faebdf4894a16c27989a9c))
* **languages:** /languages/[lang]/team replaces bulk writes that demoted PMs ([#174](https://github.com/exodus-international/translator-helper/issues/174), 2/4) ([#231](https://github.com/exodus-international/translator-helper/issues/231)) ([1dc32fb](https://github.com/exodus-international/translator-helper/commit/1dc32fb7a8d9a4a54eaab7c8a99a21de604ea8b8))
* **languages:** add /languages index and settings, drop /admin/languages ([#174](https://github.com/exodus-international/translator-helper/issues/174), 1/4) ([#230](https://github.com/exodus-international/translator-helper/issues/230)) ([144e9e7](https://github.com/exodus-international/translator-helper/commit/144e9e7b2853c1385d50242fdce45e90d5f9d21c)), closes [#150](https://github.com/exodus-international/translator-helper/issues/150) [#138](https://github.com/exodus-international/translator-helper/issues/138)
* **languages:** language managers get their own languages ([#247](https://github.com/exodus-international/translator-helper/issues/247)) ([9a948fe](https://github.com/exodus-international/translator-helper/commit/9a948fe5b58bfe4700684bd284c4d3ed8e4b9bc4)), closes [#150](https://github.com/exodus-international/translator-helper/issues/150) [#150](https://github.com/exodus-international/translator-helper/issues/150)
* **languages:** language overview rolls progress up, and fixes the index denominator ([#174](https://github.com/exodus-international/translator-helper/issues/174), 4/4) ([#234](https://github.com/exodus-international/translator-helper/issues/234)) ([417e223](https://github.com/exodus-international/translator-helper/commit/417e22308c0726ce26f3d74f7eabef51f70692b8))
* **layout:** replace top navbar with collapsible icon sidebar (sidebar-07) ([#189](https://github.com/exodus-international/translator-helper/issues/189)) ([950dd8e](https://github.com/exodus-international/translator-helper/commit/950dd8ee077681e34cb1f045428cad299b573029))
* **lint:** add content lint rules for translated documents ([#198](https://github.com/exodus-international/translator-helper/issues/198)) ([994431c](https://github.com/exodus-international/translator-helper/commit/994431cec6ef196cc46476bc2317073214695f57))
* **lint:** five rules for what the corpus actually gets wrong ([#218](https://github.com/exodus-international/translator-helper/issues/218)) ([cadd420](https://github.com/exodus-international/translator-helper/commit/cadd42038c974aed268f31f37928fb13e9579591))
* **notifications:** in-app inbox and email digests for assignments, reviews and deadlines ([#245](https://github.com/exodus-international/translator-helper/issues/245)) ([881d2b2](https://github.com/exodus-international/translator-helper/commit/881d2b22e6e5f22ca37cfe1166a671cba237606d))
* **projects:** split project identifier into slug and repository directory, make deploy optional ([#228](https://github.com/exodus-international/translator-helper/issues/228)) ([4f9383f](https://github.com/exodus-international/translator-helper/commit/4f9383f39b9e9684c48022a878d835f6452b38f4))
* **seed:** add a markdown reference document ([#202](https://github.com/exodus-international/translator-helper/issues/202)) ([3611a5c](https://github.com/exodus-international/translator-helper/commit/3611a5cb8ae2b04059c8495e44edc58f3d438610))
# [1.3.0](https://github.com/exodus-international/translator-helper/compare/v1.2.0...v1.3.0) (2026-09-09)


### Bug Fixes

* **audio:** HTML handling — pause-duration markers, data-read skip, heading pauses ([#122](https://github.com/exodus-international/translator-helper/issues/122)) ([1fb18a6](https://github.com/exodus-international/translator-helper/commit/1fb18a6b9abe194074d1b1f09ef3409edd6852bf))
* **audio:** strip invisible characters before reading the script ([#133](https://github.com/exodus-international/translator-helper/issues/133)) ([06446a2](https://github.com/exodus-international/translator-helper/commit/06446a267946b55adc81050fd3cc24e9f06433ea))
* **dashboard:** keep finished work out of "My Work" and show whose turn it is ([#152](https://github.com/exodus-international/translator-helper/issues/152)) ([3ec0231](https://github.com/exodus-international/translator-helper/commit/3ec023115d91a7b1816ca9caa20779ec609fb027))
* **documents:** give each project group a key in the overview table ([#129](https://github.com/exodus-international/translator-helper/issues/129)) ([23d7b54](https://github.com/exodus-international/translator-helper/commit/23d7b5494068fd3cccb9600daad15e1c452a14e8))
* extract release notes for minor and major releases ([#106](https://github.com/exodus-international/translator-helper/issues/106)) ([c4db1df](https://github.com/exodus-international/translator-helper/commit/c4db1dfefc3a42242ea486ebc6cc0e8c3b7fa804))
* inline project creation on the upload page ([#140](https://github.com/exodus-international/translator-helper/issues/140)) ([#141](https://github.com/exodus-international/translator-helper/issues/141)) ([3124e98](https://github.com/exodus-international/translator-helper/commit/3124e98695edf8ed70cd4ad63aedbbe184a08f19)), closes [#136](https://github.com/exodus-international/translator-helper/issues/136)
* **sidebar:** long file paths no longer widen the sidebar ([#121](https://github.com/exodus-international/translator-helper/issues/121)) ([7c6e7c0](https://github.com/exodus-international/translator-helper/commit/7c6e7c0e1a57ed2bd52a15317149bacf1fe3c4e7))
* use sentinel value for unassigned select item ([#173](https://github.com/exodus-international/translator-helper/issues/173)) ([1b575da](https://github.com/exodus-international/translator-helper/commit/1b575da020b850747ac5b565c33fcab5bdaca747))


### Features

* add pagination, search, and sorting to list pages ([#154](https://github.com/exodus-international/translator-helper/issues/154)) ([da8e588](https://github.com/exodus-international/translator-helper/commit/da8e58889732e15632ea54bac2c8a6d7988976e6)), closes [#51](https://github.com/exodus-international/translator-helper/issues/51)
* **audio:** edit the SSML a document is spoken from ([#175](https://github.com/exodus-international/translator-helper/issues/175)) ([270d00f](https://github.com/exodus-international/translator-helper/commit/270d00f9793eb936232da31ca27c5f01c2809ce7))
* **audio:** generate audio on approval and play it on the review page ([#118](https://github.com/exodus-international/translator-helper/issues/118)) ([3b5a371](https://github.com/exodus-international/translator-helper/commit/3b5a371e8793f7d089936ca1627a3d242d833e54)), closes [#109](https://github.com/exodus-international/translator-helper/issues/109) [#108](https://github.com/exodus-international/translator-helper/issues/108) [#111](https://github.com/exodus-international/translator-helper/issues/111)
* **audio:** markdown to speech script and SSML builder ([#117](https://github.com/exodus-international/translator-helper/issues/117)) ([e7e8c8d](https://github.com/exodus-international/translator-helper/commit/e7e8c8d2500ccf8b90684e7cc0d77fb975064eba)), closes [#110](https://github.com/exodus-international/translator-helper/issues/110)
* **audio:** readable download filenames and sidebar status ([#120](https://github.com/exodus-international/translator-helper/issues/120)) ([db6373b](https://github.com/exodus-international/translator-helper/commit/db6373be1da8513fbd66de4956f4cc26d61ce655))
* **audio:** regenerate, admin settings, sweep, deploy integration, analytics ([#119](https://github.com/exodus-international/translator-helper/issues/119)) ([f6903ad](https://github.com/exodus-international/translator-helper/commit/f6903ad3dd7fc7adae8807676dff505f016f9c97)), closes [#112](https://github.com/exodus-international/translator-helper/issues/112) [#108](https://github.com/exodus-international/translator-helper/issues/108) [#113](https://github.com/exodus-international/translator-helper/issues/113) [#114](https://github.com/exodus-international/translator-helper/issues/114) [#115](https://github.com/exodus-international/translator-helper/issues/115) [#116](https://github.com/exodus-international/translator-helper/issues/116) [#113](https://github.com/exodus-international/translator-helper/issues/113) [#114](https://github.com/exodus-international/translator-helper/issues/114) [#115](https://github.com/exodus-international/translator-helper/issues/115) [#116](https://github.com/exodus-international/translator-helper/issues/116)
* auto-name uploaded day documents ([#146](https://github.com/exodus-international/translator-helper/issues/146)) ([fffefdd](https://github.com/exodus-international/translator-helper/commit/fffefdd752e76d3f8fe640f92b5ffca9ec567cae)), closes [#123](https://github.com/exodus-international/translator-helper/issues/123) [#142](https://github.com/exodus-international/translator-helper/issues/142) [#143](https://github.com/exodus-international/translator-helper/issues/143)
* dedicated release notes page with per-language sections ([#185](https://github.com/exodus-international/translator-helper/issues/185)) ([bc062d5](https://github.com/exodus-international/translator-helper/commit/bc062d571371bcad64cd6720cea41296bb9d48eb))
* **documents:** content type badges and kanban type filter ([#128](https://github.com/exodus-international/translator-helper/issues/128)) ([af480fb](https://github.com/exodus-international/translator-helper/commit/af480fb495cd1690374e4d1ed545fc4a8d95f3b3)), closes [#126](https://github.com/exodus-international/translator-helper/issues/126)
* mobile experience — nav menu, translator, kanban, page headers ([#161](https://github.com/exodus-international/translator-helper/issues/161)) ([0bea3e9](https://github.com/exodus-international/translator-helper/commit/0bea3e96b873b7aa11233d0a1db40e892b06bd43))
* **preview:** render document previews with marked, matching the deploy target ([#163](https://github.com/exodus-international/translator-helper/issues/163)) ([0120423](https://github.com/exodus-international/translator-helper/commit/01204236be3148302642db63b5ffee808765999b))
* profile pictures, with Gravatar behind them ([#153](https://github.com/exodus-international/translator-helper/issues/153)) ([f1a6e15](https://github.com/exodus-international/translator-helper/commit/f1a6e152919cfc14c9f12f5f5749dc6642a44d87))
* readable document URLs ([#136](https://github.com/exodus-international/translator-helper/issues/136)) ([b304cca](https://github.com/exodus-international/translator-helper/commit/b304cca043feed70c62a79f0205c0d875232a2b4))
* readable project URLs ([#138](https://github.com/exodus-international/translator-helper/issues/138)) ([43cfda5](https://github.com/exodus-international/translator-helper/commit/43cfda562c07b0805c314eb1227b3f6b5a280337))
* real icon set and link preview card ([#135](https://github.com/exodus-international/translator-helper/issues/135)) ([d392bb7](https://github.com/exodus-international/translator-helper/commit/d392bb73658626836f876f2e3dee7e92085945f0))
* replace project membership with language-based access control ([#150](https://github.com/exodus-international/translator-helper/issues/150)) ([1881805](https://github.com/exodus-international/translator-helper/commit/18818050c8244c6e105789e0729fec199073a9ba)), closes [#73](https://github.com/exodus-international/translator-helper/issues/73)
* show the logo in the navbar and on the auth screens ([#139](https://github.com/exodus-international/translator-helper/issues/139)) ([ac93860](https://github.com/exodus-international/translator-helper/commit/ac938607444ab3e8cc6175de6f8c87a647be4e1c))


### Performance Improvements

* **analytics:** load posthog-js after the page is interactive ([#160](https://github.com/exodus-international/translator-helper/issues/160)) ([b174f59](https://github.com/exodus-international/translator-helper/commit/b174f59801125179122ec256c5f179e3560c6259))
* **app:** stream a shell instead of blocking on the slowest query ([#156](https://github.com/exodus-international/translator-helper/issues/156)) ([44620a7](https://github.com/exodus-international/translator-helper/commit/44620a7302120ae94588fe512bb97c06d73d17c7))
* **auth:** resolve the session once per request ([#155](https://github.com/exodus-international/translator-helper/issues/155)) ([596cf2c](https://github.com/exodus-international/translator-helper/commit/596cf2c212d377e9713b58cb506e59a913138edb))
* **db:** index the columns the hot queries filter and order by ([#158](https://github.com/exodus-international/translator-helper/issues/158)) ([61f72bb](https://github.com/exodus-international/translator-helper/commit/61f72bb4a528d777ec30794050010339c8cec7f6))
* **db:** stop sending every document's markdown to the list screens ([#157](https://github.com/exodus-international/translator-helper/issues/157)) ([f79a63b](https://github.com/exodus-international/translator-helper/commit/f79a63bf886ca40bd572e08ab07cf0e748331f16))
* **documents:** stop shipping every translation to the overview ([#131](https://github.com/exodus-international/translator-helper/issues/131)) ([ebfd060](https://github.com/exodus-international/translator-helper/commit/ebfd0601c5c2b032f51dc4f092dfb838d79e83de))
* **editor:** serve Monaco from our own origin instead of jsdelivr ([#159](https://github.com/exodus-international/translator-helper/issues/159)) ([c2f1c61](https://github.com/exodus-international/translator-helper/commit/c2f1c61b72eee159bcbcdf8bf6e0401b1ffd948f))
# [1.2.0](https://github.com/exodus-international/translator-helper/compare/v1.1.2...v1.2.0) (2026-08-04)


### Bug Fixes

* crash when saving user languages in the admin users table ([#102](https://github.com/exodus-international/translator-helper/issues/102)) ([9e2fa69](https://github.com/exodus-international/translator-helper/commit/9e2fa69221c46bf3c40c18c4363c058ff6d1eb6a))
* open projects in the user's assigned language ([#101](https://github.com/exodus-international/translator-helper/issues/101)) ([7a89b7e](https://github.com/exodus-international/translator-helper/commit/7a89b7e0a4a8144439d3f94fd4af81332e44f355))


### Features

* admin users data table with activity columns ([#90](https://github.com/exodus-international/translator-helper/issues/90)) ([ebcfb61](https://github.com/exodus-international/translator-helper/commit/ebcfb616c80f9a51b71cc2c1adaf146e45ec9d46)), closes [#75](https://github.com/exodus-international/translator-helper/issues/75) [#74](https://github.com/exodus-international/translator-helper/issues/74) [#76](https://github.com/exodus-international/translator-helper/issues/76) [#74](https://github.com/exodus-international/translator-helper/issues/74) [#77](https://github.com/exodus-international/translator-helper/issues/77) [#74](https://github.com/exodus-international/translator-helper/issues/74) [#78](https://github.com/exodus-international/translator-helper/issues/78) [#74](https://github.com/exodus-international/translator-helper/issues/74) [#79](https://github.com/exodus-international/translator-helper/issues/79) [#74](https://github.com/exodus-international/translator-helper/issues/74) [#79](https://github.com/exodus-international/translator-helper/issues/79) [#81](https://github.com/exodus-international/translator-helper/issues/81)
* in-app announcements (banner/modal with CTA) ([#99](https://github.com/exodus-international/translator-helper/issues/99)) ([6e9c3f2](https://github.com/exodus-international/translator-helper/commit/6e9c3f286fcace1f5b7f430a027fd52e5a173b5c)), closes [#92](https://github.com/exodus-international/translator-helper/issues/92) [#92](https://github.com/exodus-international/translator-helper/issues/92) [#93](https://github.com/exodus-international/translator-helper/issues/93) [#93](https://github.com/exodus-international/translator-helper/issues/93) [#94](https://github.com/exodus-international/translator-helper/issues/94) [#94](https://github.com/exodus-international/translator-helper/issues/94) [#95](https://github.com/exodus-international/translator-helper/issues/95) [#95](https://github.com/exodus-international/translator-helper/issues/95) [#96](https://github.com/exodus-international/translator-helper/issues/96) [#96](https://github.com/exodus-international/translator-helper/issues/96) [#97](https://github.com/exodus-international/translator-helper/issues/97) [#97](https://github.com/exodus-international/translator-helper/issues/97)
## 1.1.2 (2026-07-20)


### Bug Fixes

* identify/reset PostHog identity on client-side login and logout ([#86](https://github.com/exodus-international/translator-helper/issues/86)) ([6017bdd](https://github.com/exodus-international/translator-helper/commit/6017bdd351d7c477c92c130c934f34eeec33df16))



## 1.1.1 (2026-07-17)


### Bug Fixes

* gate analytics on build-time PostHog key instead of __loaded flag ([#84](https://github.com/exodus-international/translator-helper/issues/84)) ([bd66d8a](https://github.com/exodus-international/translator-helper/commit/bd66d8acf52edcaeabc754624672b3e52d84b644))



## 1.1.0 (2026-07-16)


### Features

* user profile, onboarding, and archiving ([#72](https://github.com/exodus-international/translator-helper/issues/72)) ([0681744](https://github.com/exodus-international/translator-helper/commit/06817448b63c8f4506c0a5094fddfa01565ea709))
* integrate PostHog for enhanced analytics tracking ([#81](https://github.com/exodus-international/translator-helper/issues/81)) ([333daea](https://github.com/exodus-international/translator-helper/commit/333daea0597d1b75efb67843ed2d3f9e65cdd326))


### Bug Fixes

* accept YAML files in document upload ([#80](https://github.com/exodus-international/translator-helper/issues/80)) ([c2445aa](https://github.com/exodus-international/translator-helper/commit/c2445aa2ada6d4c0064209476a459f4f8b1fa7e5))



## 1.0.0 (2026-06-09)

First standardized release ([#67](https://github.com/exodus-international/translator-helper/issues/67)) — baseline for this changelog. Everything before this point (project start through the initial production deploy: editor, suggestions, review workflow, GitHub deploy integration, Sentry, invitations, seeding) shipped as v1.0.0.
