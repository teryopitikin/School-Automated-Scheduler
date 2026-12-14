# LCC 2nd Sem Room Plot (SY 2026-2027)

Built 2026-12-14/15 from the workbook `LCC_Teachers_1stSem_and_2ndSem_Subjects_SY2026-2027.xlsx`.
The workbook is in `source/` (it includes staff email addresses). `source/data.json` is the extract the pages are built from (names, roles, programs, subjects and rooms, no emails).

This is a standalone static page. It does not read from or write to the scheduler app or its database. The sidebar has a link to it (“2nd Sem Room Plot”). The pages are plain static files, so they open without a login.

## Outputs (in `frontend/public/room-plot/`, served by the site at `/room-plot/`)
- `plot.html` - interactive plot (day board, weekly view, room use, flags; drag or click to edit; CSV download).
- `findings.html` - printable findings report (78 findings + the 174 subjects with no teacher).

## What it is
The workbook has no days, times, sections or 2nd-sem teaching loads. The plot is a generated proposal, not a real schedule.
Assumptions: one section per program and year level; lecture 1 h per unit (3 units = two 1.5 h meetings);
lab 3 h per unit (switchable in the page); 6-unit practicum/internship rows not plotted; rooms whose names
differ only in spelling are merged; a teacher is shown only where the same code and title was taught in 1st sem.

## Rebuild (run inside `source/`)
    python3.12 extract.py "<path to the xlsx>" data.json
    python3.12 build.py ../../../frontend/public/room-plot/plot.html
    node report.js ../../../frontend/public/room-plot/findings.html
- `core.js` - room merging, flags, the plot generator and the live clash check.
- `template.html` - the page; `build.py` inlines `data.json` and `core.js` into it.

## Still needed from the school before this can be a real schedule
1. Confirm the room list (eight rooms under two names; seven computer-lab names).
2. 2nd-sem teaching loads (teacher -> subject -> section).
3. Section counts per program and year level.
4. Decision on the seven practicum/internship rows (CCSA for BSCrim 4th year probably meets on campus).
5. Fix the five reused course codes (Cognate 2, PE 2, PE 4, ABM 2, GEE 112).

Not verified: drag-and-drop in a real browser (the move logic was tested through the edit panel path).
Nothing in the scheduler app was changed.
