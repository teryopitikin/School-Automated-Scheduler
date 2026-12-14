import openpyxl, json, sys
wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
def s(v): return '' if v is None else str(v).strip()
t = wb.worksheets[0]
teachers = []
for r in t.iter_rows(min_row=2, values_only=True):
    if not r[1]: continue
    teachers.append(dict(no=r[0], name=s(r[1]), role=s(r[3]), dept=s(r[4]),
        programs=[x.strip() for x in s(r[5]).split(',') if x.strip()],
        nClasses=r[6], nSubjects=r[7],
        subjects=[x.strip() for x in s(r[8]).split('\n') if x.strip()],
        rooms=[x.strip() for x in s(r[9]).split(',') if x.strip()]))
rooms = []
for r in wb['Rooms'].iter_rows(min_row=2, values_only=True):
    if not r[1]: continue
    rooms.append(dict(no=r[0], name=s(r[1]), desc=s(r[2]), loc=s(r[3]), cap=r[4],
        programs=[x.strip() for x in s(r[5]).split(',') if x.strip()]))
subjects = []
for i, r in enumerate(wb['2nd Sem Subjects (Prospectus)'].iter_rows(min_row=2, values_only=True)):
    if not r[0]: continue
    subjects.append(dict(row=i+2, program=s(r[0]), curriculum=s(r[1]), year=s(r[2]), code=s(r[3]),
        title=s(r[4]), units=r[5], type=s(r[6])))
json.dump(dict(teachers=teachers, rooms=rooms, subjects=subjects), open(sys.argv[2], 'w'), ensure_ascii=False)
print(len(teachers), len(rooms), len(subjects))
