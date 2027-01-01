# Monthly update

NHS England publishes new figures at 9.30am on a Thursday, usually the second of the month. File addresses have random endings, so read them from the pages below in a normal browser.

| File | Page |
|---|---|
| RTT "Full CSV data file", "Missing adjustments", "RTT Overview Timeseries Including Estimates" | [RTT data for the year](https://www.england.nhs.uk/statistics/statistical-work-areas/rtt-waiting-times/rtt-data-2026-27/) |
| "AmbSYS ... to ..." csv | [Ambulance Quality Indicators](https://www.england.nhs.uk/statistics/statistical-work-areas/ambulance-quality-indicators/) |
| "C2 times by ICB" and "Average handover time series" | [Ambulance management information](https://www.england.nhs.uk/statistics/ambulance-management-information/) |

1. Add the month's RTT zip address to `rtt-files.json`. Run `waiting.py`. If NHS England has revised earlier months, run it again with each revised file.
2. Read the footnotes in the C2 by ICB file, and edit `ambulance-flags.json` and the "Local areas" paragraph in `ambulance/index.html` to match. Run `ambulance.py`.
3. Open both pages and check the newest month before pushing.

Both scripts need Python with pandas, numpy and openpyxl. They stop without writing anything if the figures fail their checks, for example if England's waiting list does not match NHS England's own series. They will also stop when the 36 local areas change, and `ambulance.py` stops at the new financial year (April 2027 data, out in May), when NHS England starts a new C2 by ICB file.
