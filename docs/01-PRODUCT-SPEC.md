# 01 — Product Specification

## 1. One-line pitch

**WearCircle remembers every piece of clothing you own and tells you exactly what to wear for any occasion — in seconds.**

## 2. The problem

- Deciding what to wear for a specific event (a wedding, a family function after a long time, a party with friends, going home from college) takes a lot of time and causes stress.
- People forget what they own. Good clothes stay unused while people repeat the same 5 outfits.
- Generic fashion advice is useless because it suggests clothes the person does not have.

## 3. The solution

1. **Digital wardrobe.** After buying something, the user takes a photo and uploads it. AI identifies what it is (category, colours, pattern, material, formality, season, suitable occasions). The user can correct anything.
2. **Occasion → outfit.** The user describes where they are going in normal words (English or Hinglish). The app understands the occasion and recommends **3 complete outfits made only from the user’s own items**, each with a short reason.
3. **Learns over time.** The user marks which outfit they chose / wore and gives a thumbs up or down. The app avoids repeating outfits recently worn and learns preferences.

## 4. Target users (v1)

- Primary: college students and young working people in India, 18–30, who buy clothes regularly and attend many social events (weddings, family functions, college fests, parties).
- The app must work for **all genders** and for **Indian ethnic wear** (kurta, sherwani, Nehru jacket, saree, lehenga, salwar kameez, dupatta, juttis, mojaris…) as well as western wear.
- Device reality: most users are on Android phones with mid-range cameras and sometimes slow mobile data. **Mobile-first** design is mandatory.

## 5. MVP scope (must ship in 13 days)

### 5.1 Account

- Sign up / sign in with Google or email (Clerk).
- Short onboarding: name, style section preference (menswear / womenswear / both), city (for weather later), optional style preferences.
- Profile page: edit preferences, **export my data**, **delete my account** (deletes photos too).

### 5.2 Wardrobe

- Upload 1–10 photos at once from camera or gallery (JPEG, PNG, WebP, HEIC; max 10 MB each; compressed in the browser before upload).
- Each photo = one item. Item states: `uploading → processing → ready` (or `failed` with a clear reason, e.g. “This photo doesn’t look like clothing”).
- AI-extracted attributes (editable): name, category, subcategory, slot, colours, pattern, material, fit, formality (1–5), warmth (1–5), seasons, suitable occasions, style tags, short description.
- Wardrobe grid with filters (slot, category, colour, occasion) and text search.
- Item detail: large photo, attributes, edit, re-analyse, archive, delete, wear count, last worn date.
- Recently deleted: a deleted item can be restored for 7 days, then it and its photo are removed for good. Deleting the account removes everything at once.
- Optional purchase info: date, price, store.

### 5.3 Recommend

- A text box: “Where are you going?” with example chips (“Friend’s brother’s wedding”, “Family function at nani’s house”, “College fest”, “Party with friends”, “Going home from hostel”).
- Optional fields: date, time of day, indoor/outdoor, city.
- Result: 3 outfits. Each outfit shows item photos (top/bottom/footwear/layer/accessory), a title (“Classic festive”), 1–3 sentence reason, and a “why this” breakdown (formality match, colour harmony, season).
- Actions per outfit: thumbs up / down, “I’ll wear this” (logs wear), “Swap one item” (shows next-best alternatives for that slot).
- If the wardrobe cannot make a good outfit for the occasion, say so honestly and say what is missing (“You don’t have formal footwear — your best option is…”).

### 5.4 History

- List of past requests and chosen outfits; wear log (“Worn on 12 Jan for Rahul’s sister’s wedding”).

### 5.5 Trust

- Privacy policy, terms, clear statement: “Your photos are private, used only to give you recommendations, never sold, never used to train public models.”
- Data export (JSON + image links) and full account deletion.

## 6. Non-goals for v1 (do not build now)

- Virtual try-on, generating images of the user wearing outfits.
- Shopping recommendations / affiliate links.
- Social features (sharing wardrobes, following friends).
- Background removal of item photos (stretch, only if time allows).
- Multiple languages in the UI (UI is English; occasion input may be English or Hinglish).
- Native Android app (planned next: first as a Play Store **TWA** of the PWA, then **Expo / React Native**).

## 7. User flows

### Flow A — First use

1. Landing page → “Get started” → Clerk sign-up (Google one-tap).
2. Onboarding (3 short steps) → Wardrobe page empty state: “Add your first 5 items to get recommendations.”
3. Upload photos → items appear immediately with a “Analysing…” shimmer → become ready in ~5–15 s each.
4. After ≥ 1 top, 1 bottom (or 1 one-piece) and 1 footwear are ready, the “Get outfit ideas” button unlocks.

### Flow B — Recommendation

1. User types “Going to my friend’s brother’s wedding reception, evening, it’s in a banquet hall”.
2. App shows a progress state with steps (“Understanding occasion → Picking from your 42 items → Styling outfits”).
3. Within ~10 s, 3 outfits appear. User taps “I’ll wear this” on #2 → wear log saved.

### Flow C — Correction

1. AI says a kurta is a “shirt”. User opens item → edits category → saves. The item is re-embedded; future recommendations use the corrected data. User edits always win over AI.

## 8. Success metrics (first month)

| Metric | Target |
| --- | --- |
| Activation: users who upload ≥ 5 items | ≥ 40% of sign-ups |
| Users who request ≥ 1 recommendation | ≥ 60% of activated users |
| Recommendation thumbs-up rate | ≥ 70% |
| Recommendation latency p95 | ≤ 12 s |
| Non-AI API latency p95 | ≤ 300 ms |
| Uptime | ≥ 99.5% |
| Item tagging accuracy (category correct, from user edits) | ≥ 90% |

## 9. Quality bar (“trustable”)

- No outfit ever contains an item the user does not own (validated in code, not trusted to the AI).
- No user can ever see another user’s data (every DB query scoped by user ID; tested).
- The app still gives an answer when the AI provider is slow or down (rule-based fallback).
- Clear loading, empty and error states everywhere. No blank screens, no raw error messages.
- Accessible: keyboard navigation, alt text, colour contrast AA.
