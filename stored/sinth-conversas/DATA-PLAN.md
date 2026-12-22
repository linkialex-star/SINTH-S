# Data Plan

## Context provenance
- `Quero que você crie um site pra abrigar as conversas que eu vou enviar, e elas devem ser separadas por datas, em uma time line, com ilustrações, principalmente das melhores piadas, humor.` (verbatim build request; defines the primary workflow: a private conversation archive on a date-separated timeline with illustrations of the best jokes)
- `Comece VAZIO, com um estado inicial acolhedor convidando a adicionar a primeira conversa — não invente conversas, piadas, nomes nem datas de exemplo` (parent-agent detail for this build; the archive starts empty, no seed rows)
- `aceitar colar texto no formato "Nome: mensagem" por linha e montar os balões` (parent-agent detail; chat-bubble parsing from pasted text)
- `permita anexar/trocar a imagem da conversa e mostre um espaço visual bonito quando ainda não houver ilustração. Não gere retratos identificáveis de pessoas reais.` (parent-agent detail; illustration slot per conversation, generic characters only)

## Tested sources
No external data source is fetched. All content is entered by Alex in the UI and persisted in the artifact database. Illustrations come from two user-initiated channels only:
- Upload: Alex attaches an image file in the UI; bytes are stored via `ctx.blobs` and only the blob key is persisted.
- On-demand generation: a "Gerar ilustração" button calls `ctx.tool.generate_media` in a server action with a prompt built from the conversation's own title/highlight text, explicitly requesting generic cartoon characters (no identifiable real people, no text in the image); the returned blob key is persisted and rendered from owned storage. Verified the API shape in the installed SDK types (`node_modules/@hatch/space-sdk/dist/verticals.d.ts`: `generate_media(prompt, {orientation}) -> {blobKey, url, contentType, bytes}`, stored in this Space's blobs with a stable own-origin URL).

## Long-term data behavior
- **Refresh policy**: none; no external data, no schedule. Data changes only when Alex adds/edits/deletes.
- **Growth**: one row per conversation; illustration blob per conversation at most (replaced on change).
- **Ordering**: timeline newest first, grouped by year > month > day; period filter (ano/mês) and text/participant/tag search filter client-side over the full list.
- **Time semantics**: conversation date is a plain calendar date (YYYY-MM-DD) chosen by Alex, rendered in pt-BR; no timezone conversion. Created/updated instants are internal only.

## Rejected approaches
- **Tried**: seeding sample conversations so the timeline looks full.
  **Why rejected**: explicitly forbidden; starts empty with a welcoming empty state.
- **Tried**: pre-generating decorative illustration assets at build time.
  **Why rejected**: illustrations must depict each conversation's own best joke, which doesn't exist yet; a designed placeholder plus on-demand generation/upload serves the workflow honestly.

## Update 2026-12-17 — comic-strip carousel + anonymization
- `Não, você vai pegar as conversas e criar quadrinhos com elas. Ocultando nomes e informações pessoais. Fazendo uma espécie de carrossel de quadrinhos por data.` (verbatim edit request)
- Experience redesigned: each date is a comic episode — a swipeable carousel of panels (illustration + speech balloons, arrows/dots/counter), still organized on the date timeline with search/filters.
- Anonymization is enforced server-side before storage: real speaker names map to a generic recurring cast (O ADM, O Confuso, A Animada, O Filósofo, A Sarcástica, O Empolgado, O Sumido, A Dramática) with fixed visual descriptions for generated art; phone numbers, e-mails, @handles and links are scrubbed from all text; WhatsApp system noise (entrou/saiu etc.) is dropped on import. Generated panels depict only the generic cast, no text in image.
- The 3 demo episodes already registered (2024-10-31 group birth, 2024-11-01 sexta-cheira, 2025-05-14 symptoms) are rewritten once by the idempotent `prepareComicEpisodes` post-submit action into multi-panel anonymized episodes, reusing each existing illustration in its punchline panel and generating the missing panel art. No new conversations invented.

## Update 2026-12-17 (2) — best jokes, narrative-first layout
- `Selecione as melhores piadas, adapte para quadrinhos, o layout do site deve facilitar a leitura, ser intuitivo e sofisticado, sem excesso de informações. Esqueça datas, horários, foque na narrativa e no quadrinho.` (verbatim edit request)
- Six new episodes were registered by the parent agent from the December material Alex sent (RH panetone, fridge crimes, mustache flirt, IPVA scam, coffee/Megazord shower, drawing client), already anonymized with the generic cast.
- Interface redesigned: no dates/times, timeline, search, filters, tags or participant chips on screen. A clean cover shelf (featured episode + cover grid, title + panel count only) opens a focused reader: large panel carousel (swipe/arrows/dots/counter), best-joke quote, next-story button. Date stays internal for reading order only; the form no longer asks for date/tags.
- `refineComicCollection` (idempotent post-submit): anonymizes any real name left (the symptoms episode still had one), creates missing panels, strips dates from captions, and illustrates every panel missing art (concurrency 4, resumable). Image prompts sanitize phrases the model would refuse; dialogue text is unchanged.

## Update 2026-12-22 — Sinth universe uniformization
- `Organize os projetos por lista, intuitiva, e faça a revisão de projeto por projeto, aprimorando cada um, dentro do universo Sinth, inclusive uniformizado a marca.` (verbatim edit request), with user reference images: Sinth modular geometric mark (block S, modules that connect/separate/evolve, punctual teal/blue/violet accents) + lowercase "sinth" wordmark; minimalist black-and-white editorial direction, large typography, empty space, big numbers, thin rules, high contrast.
- This project renamed in-interface and in `space.json` to **Sinth Conversas** (slug unchanged). Shelf became an intuitive numbered index (01, 02, …) with a featured first episode; reader keeps swipe/arrows/keyboard with a thin progress rule and big episode/panel numbers. Existing panel art is rendered monochrome (`grayscale + contrast`) so the whole collection joins the system without regenerating or discarding any illustration; new generated panels use a monochrome ink prompt with tiny teal/blue/violet square accents and matching cast outfits.
- Unchanged: anonymization (generic cast, PII scrubbing), episodes/panels data, no dates/times in the interface, add/edit/delete, upload/generate/remove panel art, best-joke highlight, next-story navigation. No external source; no new data.

## Update 2026-12-22 (2) — drastic simplification
- `tá muito poluído os portais, muita informação na mesma tela... deixando funções básicas, e informações mais avançadas e configurações em locais específicos dentro de cada plataforma... elementos aparecendo sobre os outros` (verbatim edit request) + parent directive: clean episode list + reader only; create/edit/settings in a specific discreet place; nothing overlapped; no texts/statistics up front; own Sinth brand.
- Shelf is now only the numbered episode list (number + title) under the Sinth mark, with a discreet "Novo episódio" text button. Removed: headline/manifesto, description, episode/panel counts, featured cover, thumbnails, panel counts.
- Reader is only back + title + panel + dialogue + prev/next with a plain counter; best-joke quote and next episode appear only on the last panel. Removed overlays: caption badge (now a caption line above the art), "Fim?" badge, floating image-action buttons, progress bar, edit/delete icons.
- All advanced actions live in a closed-by-default "Ajustes" section inside the reader: edit, illustrate missing panels, generate/attach/remove the current panel's art, delete with inline confirmation. Create/edit form is now its own page instead of a modal; no element overlaps another.
- Unchanged: anonymization (generic cast, PII scrubbing), all episodes/panels/art, swipe/arrows/keyboard reading, monochrome Sinth system. No external source; no data change.
