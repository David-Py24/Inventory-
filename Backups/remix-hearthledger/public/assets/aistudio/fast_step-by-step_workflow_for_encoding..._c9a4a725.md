Encoding one notebook quickly without typos, treat it like a **batch data pipeline** rather than casual typing. The secret to speed and accuracy is **keyboard-only entry** (never touching the mouse) paired with **page-by-page checksums** so any typo is caught immediately on that exact page instead of 80 pages later.

### **Phase 1: 5-Minute Physical Prep (Before Opening the Laptop)**

> 1. **Tag & Date the Cover:** Stick a label on the front (NB-01 \| Jan–Mar 2023\) and log it in a notebooks metadata table so you never mix up progress.  
> 2. **Number Every Written Page:** Flip through and write a quick page number (1 to 160\) in the top corner of every page that has entries. Skip blank pages.  
> 3. **Highlight Page Subtotals & Unlisted Drawer Totals:** With a highlighter or colored pen, circle the handwritten bottom total on each page (or daily cutoff) and put a small star (★) next to lump-sum drawer entries that include unlisted goods. This lets your eyes jump straight to control numbers during reconciliation.

### **Phase 2: Fast, Typo-Resistant Batch Entry (CSV Staging → SQLite)**

Do **not** type directly into a raw SQLite GUI—use a clean spreadsheet grid (or a lightweight local web/Electron form with autocomplete) that exports to CSV, then import validated batches into SQLite.

> 1. **Use Sticky Defaults:** Configure your entry sheet/form so notebook\_id (NB-01), sale\_date, and page\_number automatically carry down from the row above until you change them. You should only ever type **item, qty, and amount**.  
> 2. **Stick to the Numpad & Tab Key:** Keep your left hand on Tab / Enter and your right hand on the numeric keypad. Never reach for the mouse while entering a page.  
> 3. **Standardize Item Names with Autocomplete / Short Codes:** Use dropdown validation or 3-to-4-letter shorthand codes (e.g., NES-ICE → Nescafé Ice Roast, LUMP-DRW → Unlisted Drawer Cash) so you never create duplicate spellings like "Nescafe", "Nescafé", and "Nescf" that break analytics later.  
> 4. **End-of-Page Checksum (The 10-Second Rule):** As soon as you finish typing the last line of Page 1, check the live SUM of Page 1 in your staging sheet against the highlighted handwritten total at the bottom of Page 1:  
   * **If they match:** Flip to Page 2 immediately.  
   * **If they differ by ₱X:** Scan *only* the 15–30 lines on Page 1 for a transposed digit (e.g., 150 typed as 510\) or missed line before moving on. Catching errors per page takes 10 seconds; hunting through an entire notebook takes hours.

### **Phase 3: Validation, Import & Lock**

Once all pages in NB-01 are entered and every page checksum matches:

> 1. **Run an Automated Lint Script Before SQLite Import:** Run a quick Python or SQL validation script on the CSV batch to catch structural typos automatically:  
   * Missing or out-of-range dates (e.g., typing 2025 instead of 2023 inside NB-01).  
   * Negative or zero amounts, or unusually high single-line amounts (amount \> 5000 PHP) flagged for a quick visual double-check.  
   * Unrecognized item names not in your master item list.  
> 2. **Commit & Lock the Notebook:** Import the validated batch into SQLite inside a single transaction, mark NB-01 status as RECONCILED in your notebooks table, sync the batch to your cloud PostgreSQL mirror, and generate that period's 1-page PDF summary for your physical binder.  
> 3. **Physical Sign-Off:** Write "ENCODED & VERIFIED \[Date\]" on the inside front cover of NB-01 and place it into your sealed storage bin before pulling out NB-02.

With this rhythm—**prep → sticky-default numpad entry → 10-second page checksum → script lint → lock**—you can cleanly process an entire 80-leaf notebook in **45 to 90 minutes** with near-zero transcription errors.