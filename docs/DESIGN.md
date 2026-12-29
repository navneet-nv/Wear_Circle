# WearCircle design

## The idea

The website is made of cloth, and the cloth changes with where you are going. Each occasion has a real textile. Choosing one soaks a new dye across the page, and an outfit drops onto it.

| Occasion | Cloth | Name in code |
| --- | --- | --- |
| Haldi | Turmeric cotton with bandhani dots | `haldi` |
| Mehndi | Henna green leheriya | `mehndi` |
| Reception | Wine silk with gold zari | `reception` |
| College fest | Indigo denim with topstitching | `college` |
| Interview | Pale blue striped shirting | `interview` |

## Building blocks

- **`ClothPanel`** (`apps/web/src/cloth`): a panel of live cloth. Put `data-calm` on text blocks inside it, and the pattern fades out behind them.
- A panel whose cloth changes (`cloth={…}`) soaks in the new one from its text. The welcome steps use this.
- **`Garment`** (`apps/web/src/garments`): 14 flat drawings in any colour. Decorative only: always name the garment in text as well.
- **`.display`**: headlines. Narrow, heavy Anek Latin, sentence case. Body text uses the normal width.
- **`useScenes`** (`apps/web/src/features/landing`): plays a drawing once when it scrolls into view. Scenes side by side play in order; below each other they do not wait.
- **`ChoicePills`** (same folder): one choice out of a few. A swipeable row on phones, wrapped on wider screens.
- **Colour tokens** (`apps/web/src/index.css`): rani pink leads, on white by day and on aubergine at night. All other colour comes from cloths and clothes. Use the tokens (`bg-secondary`, `text-muted-foreground`), never raw colours, in the app.

## The landing page

1. **First screen:** the outfit sits right under the choice, so one tap shows its answer, on the smallest phone too. The cloth goes through all occasions once by itself, then rests.
2. **Snap, Describe, Wear** tell one story: a green anarkali, "Cousin's wedding, evening, outdoor", and three outfits with reasons. The first one uses the anarkali.
3. **The rail:** the same anarkali hangs there as "Never worn". A choice slides the matching clothes to the front.
4. **Privacy, questions, ending.** Keep the answers in `Questions.tsx` in step with the real limits and services.

After the first screen the header follows along with the sign-up button.

## The outfit pages

- **Question:** the text box and its button fit on the first screen of a small phone; examples come after them. No cloth here.
- **Answer:** the header wears the cloth of the occasion (`occasion-view.ts`). A haldi and a mehndi have their own, a funeral gets the quietest one.
- **`OutfitPhotos`:** one frame of 4:5 for every outfit, so that any photos look tidy. A one-piece fills it, with the shoes in the corner; a top and a bottom stand side by side above the shoes.

- **Actions:** "I'll wear this" is the one strong button of a card. Afterwards it says so and offers "Undo". "Swap a piece" opens a panel: first which piece, then for what.
- **History:** rows on `bg-secondary`, with the photos as the only colour. An answer shows the outfit that was worn, not the first one.

## Rules for new pages

1. **One cloth per screen at most.** In the app it belongs to a greeting or a result, not to lists and forms. The user's own photos are the colour there.
2. **Motion answers something.** A tap, a scroll, a result arriving. No decoration that loops next to things people are reading.
3. **Everything still works without motion.** With `prefers-reduced-motion`, or without WebGL, the page is complete and still. Anything that moves by itself for more than 5 seconds needs a pause button.
4. **Text on cloth uses the cloth's `ink` colour.** `tests/cloth.test.ts` checks its contrast.
5. **The keyboard never gets lost.** When a button goes away after it was pressed, the focus moves to what took its place (`OutfitActions`, `ConfirmDialog.focusAfterConfirm`). What it reaches is never under a bar at the bottom: a new fixed or sticky bar needs its height in `--bars` (`index.css`).
6. **Phones first.** Check at 360 px. The cloth lowers its own resolution on slow devices; do not add a second canvas to a page.
7. **Say what is true.** Examples are labelled as examples, and unfinished pages say so.
