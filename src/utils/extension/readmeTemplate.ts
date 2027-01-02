export function buildExtensionReadme(extensionVersion: string, isEn: boolean): string {
  const readmeMd = isEn
    ? `# Rusty Squirrel v${extensionVersion} — Stash & Hoard Instagram Media Locally for Chrome & Brave

## Stash, Hoard & Forage
- **Stash** (single save): Save 1 post, 1 reel, or 1 active Story/Highlight slide in highest native quality.
- **Hoard** (bulk archive): Collect many posts at once from Profiles, Saved Posts, or all Story/Highlight slides (default limit: **30** posts, \`0\` = all).
- **Forage** (sift one by one on Saved & Profile): Click **Forage** on either the \`Rusty · Saved\` or \`Rusty · Profile\` dock, then press **Y** (Stash + Next post — plus Auto-unsave on Saved), **H** (Next carousel slide), **N** (Skip -> Next post), or **Esc** to exit.
- **Clean Folders**: Files always land neatly in \`Downloads/RustySquirrel/<username>/Posts|Reels|Stories|Highlights/\`. Items hoarded from Saved automatically route into their true Instagram category (\`Posts\` or \`Reels\`) — no redundant \`saved\` folder.

## Optional Extra Platforms (Stash Only)
Enable any site opt-in anytime in extension **Settings -> Optional Extra Platforms** (uses MV3 \`optional_host_permissions\`, so Instagram-only users are never prompted at install):
- **WhatsApp Web Status** (\`web.whatsapp.com\`): Opens a draggable \`Rusty · WA Status\` dock when viewing photo or video Statuses and saves to \`Downloads/RustySquirrel/WhatsApp/<Contact>/Status/\`.
- **Facebook Stories & Reels** (\`facebook.com\`): Opens a draggable \`Rusty · FB Story\` or \`Rusty · FB Reels\` dock to Stash original photos and progressive MP4 videos to \`Downloads/RustySquirrel/Facebook/<Author>/Stories|Reels/\`.
- **Threads** (\`threads.com\` / \`threads.net\`): Adds inline **Stash** buttons on photo, video & carousel posts and saves to \`Downloads/RustySquirrel/Threads/<Author>/Posts/\`.
- **Twitter / X** (\`x.com\` / \`twitter.com\`): Adds inline **Stash** buttons on media tweets (orig photos, highest-bitrate MP4 videos & GIFs with quote-tweet isolation) and saves to \`Downloads/RustySquirrel/X/<Author>/Posts/\`.
- **TikTok** (\`tiktok.com\`): Adds inline **Stash** buttons & a draggable \`Rusty · TikTok\` dock for no-watermark videos, photo slides (photos only, no audio), and web Stories saving to \`Downloads/RustySquirrel/TikTok/<Author>/Posts|Stories/\`.

## Verified Features
- **Compact Unified 4-Mode Floating Docks**: Single-row Liquid-Glass header (\`Rusty · Saved\`, \`Rusty · Profile\`, \`Rusty · Story\`, \`Rusty · Reels\`) with embedded Rusty logo, **top-center** default placement on Saved pages, collapsible **Advanced Options** drawer (Limit, Auto-unsave, Keep collections, Skip videos, Direct Folder picker), live per-file progress bars (MB & %), and one-click **Collapse to Acorn icon** across every mode.
- **Smart Operational Defaults & Collection Guard**: Bulk **Hoard** defaults to **30** posts, **Auto-unsave** is enabled by default on \`/saved/\` after verified completion, and enabling **Keep collections** downloads items inside an Instagram Collection while safely cancelling the 2-click unsave modal so they stay saved.
- **Optional Download Modes to Bypass Save As Dialogs**: Keeps standard Chrome/Brave downloads as default, with two optional modes in **Settings**:
  - **Direct Folder Write**: Uses the File System Access API to write files directly into a user-chosen folder with zero browser Save As popups.
  - **Single .zip Bundle**: Combines multi-slide or Hoard batches into 1 \`.zip\` archive (auto-splitting around 40 MB if very large) so Save As prompts only once per batch.
- **Bilingual English & Indonesian UI**: Switch between English and Bahasa Indonesia anytime inside the extension **Settings** page — updates Popup, Settings, and all floating docks immediately.
- **Sequential Stash Queue & Persistent ✓ Stashed Badges**: Clicking **Stash** on multiple posts adds them to a rate-limit-safe FIFO queue (with a live mini queue bar & cancel button), waits for verified completion, and marks each post permanently as **✓ Stashed** across scrolling and reloads.
- **Public & Private Shortcode Decoding**: Automatically slices the first 11 characters of 38–39-char private shortcodes to decode \`media_id\` and call same-origin \`/api/v1/media/<media_id>/info/\` using your active session.
- **Verified Local Duplicate Scanner (Dedicated Full-Tab Page)**: Open from the Popup (**Duplicates**) or Settings (**Open Duplicate Scanner**) to scan your \`RustySquirrel\` folder 100% locally in a dedicated full-tab workspace with persistent incremental IndexedDB caching, SHA-256 + direct byte-for-byte exact verification, visual dHash/aHash + 32×32 RGB pixel correlation (including 3-frame video check) for different-resolution duplicates, persistent false-positive flagging ("Not a duplicate" / per-file split / reversible "Not Duplicates" tab), space-savings sort, and full-size Lightbox comparison.
- **100% Local & Private**: Zero external servers, zero telemetry, and Instagram-only default \`host_permissions\`.

## How to Install in Google Chrome / Brave
1. Extract this ZIP archive to a permanent folder on your computer.
2. Open \`chrome://extensions\` (Chrome) or \`brave://extensions\` (Brave).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked**, then select the \`rusty-squirrel-extension\` folder.

## Background Downloads & Large Batch Tips
- **Switching tabs**: Downloads continue running in the background across all modes (Standard, Direct Folder, and \`.zip\`), as long as the Instagram tab stays open and is not put to sleep by Chrome/Brave **Memory Saver**.
- **Large batches with Auto-Unsave**: Keep Instagram in a separate window or add \`instagram.com\` to your browser's **Memory Saver** always-active list.
- **Direct Folder Write on Brave**: Brave disables \`showDirectoryPicker\` by default — open \`brave://flags/#file-system-access-api\`, set it to **Enabled**, and relaunch Brave (or use **Single .zip Bundle** mode with zero flags).

## Optional: Recompile Rust Core to WebAssembly
\`\`\`bash
cd rusty-squirrel-extension/rust-core
chmod +x build-wasm.sh
./build-wasm.sh
\`\`\`
`
    : `# Rusty Squirrel v${extensionVersion} — Ekstensi Chrome & Brave untuk Stash & Hoard Media Instagram Lokal

## Kamus si Rusty: Stash, Hoard & Forage
- **Stash** (*memungut* — satuan): Mengunduh cepat 1 post, 1 reel, atau 1 slide Story/Highlight dalam kualitas asli tertinggi.
- **Hoard** (*mengumpulkan / mengoleksi* — massal): Mengunduh banyak konten sekaligus dari Profil, Saved, atau seluruh slide Story/Highlight (batas default **30** post, \`0\` = semua).
- **Forage** (*memilah* — satu per satu di Saved & Profil): Klik **Forage** di dock \`Rusty · Saved\` atau \`Rusty · Profile\`, lalu tekan **Y** (Stash + Next post — plus Unsave otomatis di Saved), **H** (Slide carousel berikutnya), **N** (Lewati -> Next post), atau **Esc** untuk keluar.
- **Struktur Folder Rapi**: Seluruh file tersimpan di \`Downloads/RustySquirrel/<username>/Posts|Reels|Stories|Highlights/\`. Konten dari Saved otomatis masuk ke kategori Instagram aslinya (\`Posts\` atau \`Reels\`) tanpa folder \`saved\` terpisah.

## Platform Tambahan Opsional (Khusus Stash)
Aktifkan kapan saja di halaman **Pengaturan ekstensi -> Platform Tambahan Opsional** (menggunakan \`optional_host_permissions\` MV3, jadi pengguna khusus Instagram tidak diminta izin tambahan saat memasang):
- **WhatsApp Web Status** (\`web.whatsapp.com\`): Memunculkan dock \`Rusty · WA Status\` saat membuka Status foto/video lalu menyimpannya ke \`Downloads/RustySquirrel/WhatsApp/<Kontak>/Status/\`.
- **Facebook Stories & Reels** (\`facebook.com\`): Memunculkan dock \`Rusty · FB Story\` atau \`Rusty · FB Reels\` untuk Stash foto asli & video MP4 ke \`Downloads/RustySquirrel/Facebook/<Akun>/Stories|Reels/\`.
- **Threads** (\`threads.com\` / \`threads.net\`): Menambahkan tombol **Stash** pada postingan foto, video & carousel lalu menyimpannya ke \`Downloads/RustySquirrel/Threads/<Akun>/Posts/\`.
- **Twitter / X** (\`x.com\` / \`twitter.com\`): Menambahkan tombol **Stash** pada tweet foto asli (orig), video MP4 & GIF (terpisah dari quote tweet) ke \`Downloads/RustySquirrel/X/<Akun>/Posts/\`.
- **TikTok** (\`tiktok.com\`): Menambahkan tombol **Stash** & dock \`Rusty · TikTok\` untuk video tanpa watermark, slide foto (foto saja tanpa audio), dan Story web ke \`Downloads/RustySquirrel/TikTok/<Akun>/Posts|Stories/\`.

## Fitur Terverifikasi
- **Dock 4 Mode Ringkas & Seragam**: Satu baris Liquid Glass (\`Rusty · Saved\`, \`Rusty · Profile\`, \`Rusty · Story\`, \`Rusty · Reels\`) dengan logo Rusty tertanam, posisi bawaan **tengah atas** pada halaman Saved, laci **Opsi Lanjutan** tersembunyi (Batas, Auto-unsave, Pertahankan koleksi, Lewati video, Pilih Folder), bilah progres per file langsung (MB & %), serta tombol **kecilkan jadi ikon buah ek** di semua mode.
- **Default Cerdas & Pelindung Collection**: Batas default **Hoard** diatur ke **30** post, **Unsave otomatis** aktif secara bawaan di \`/saved/\` setelah seluruh slide selesai terunduh, dan opsi **Pertahankan koleksi** tetap mengunduh item di dalam Collection tanpa meng-unsave (membatalkan dialog konfirmasi 2 klik).
- **Mode Unduhan Opsional untuk Melewati Dialog Save As**: Mempertahankan unduhan standar Chrome/Brave sebagai bawaan, ditambah dua mode opsional di halaman **Pengaturan**:
  - **Tulis Langsung ke Folder**: Memakai File System Access API untuk menulis file langsung ke folder pilihan Anda tanpa dialog Save As sama sekali.
  - **Bundel 1 File .zip**: Menggabungkan banyak slide atau batch Hoard ke 1 arsip \`.zip\` (otomatis terpecah per ~40 MB jika sangat besar) agar dialog Save As hanya muncul sekali per batch.
- **Dukungan Dwibahasa (Bahasa Indonesia & English)**: Ubah bahasa kapan saja di halaman **Pengaturan** ekstensi — langsung memperbarui Popup, Pengaturan, dan seluruh dock mengambang.
- **Antrean Stash Berurutan & Penanda ✓ Stashed Persisten**: Klik **Stash** di beberapa postingan berurutan untuk masuk antrean FIFO anti rate-limit lengkap dengan bilah antrean mini & penanda **✓ Stashed** yang tetap utuh lintas scroll dan reload.
- **Shortcode Privat 38–39 Karakter**: Otomatis memotong 11 karakter awal untuk dekode Base64 -> \`media_id\` lalu memanggil endpoint same-origin \`/api/v1/media/<media_id>/info/\` menggunakan sesi login aktif Anda.
- **Pemindai & Penghapus Duplikat Terverifikasi (Halaman Tab Khusus)**: Buka dari Popup (**Duplikat**) atau Pengaturan (**Buka Pemindai Duplikat**) untuk memindai folder \`RustySquirrel\` secara 100% lokal di ruang kerja tab penuh dengan indeks cache IndexedDB inkremental, SHA-256 + byte-per-byte untuk duplikat identik, visual dHash/aHash + piksel RGB 32×32 (termasuk 3 frame video) untuk duplikat beda resolusi, penandaan deteksi keliru ("Bukan duplikat" / pisah 1 foto / tab "Ditandai Keliru" yang bisa dipulihkan), urutkan hemat ruang, dan perbandingan Lightbox layar penuh.
- **100% Lokal & Privat**: Nol server luar, nol pelacakan, tanpa kredensial keluar dari browser.

## Cara Memasang di Google Chrome / Brave
1. Ekstrak arsip ZIP ini ke folder permanen di komputer Anda.
2. Buka \`chrome://extensions\` (Chrome) atau \`brave://extensions\` (Brave).
3. Aktifkan **Developer mode** di pojok kanan atas.
4. Klik **Load unpacked**, lalu pilih folder \`rusty-squirrel-extension\`.

## Tips Unduh di Latar Belakang & Batch Besar
- **Berpindah tab**: Proses unduh tetap berjalan di latar belakang pada semua mode (Standar, Tulis Langsung ke Folder, maupun \`.zip\`), selama tab Instagram tidak ditutup atau ditidurkan oleh fitur **Memory Saver** Chrome/Brave.
- **Batch besar dengan Unsave otomatis**: Letakkan Instagram di jendela terpisah atau kecualikan \`instagram.com\` dari **Memory Saver**.
- **Tulis Langsung ke Folder di Brave**: Brave menonaktifkan \`showDirectoryPicker\` secara bawaan — buka \`brave://flags/#file-system-access-api\`, ubah ke **Enabled**, lalu **Relaunch** (atau pilih mode **Bundel 1 File .zip** tanpa ubah flag).

## Opsional: Kompilasi Inti Rust ke WebAssembly
\`\`\`bash
cd rusty-squirrel-extension/rust-core
chmod +x build-wasm.sh
./build-wasm.sh
\`\`\`
`;


  return readmeMd;
}
