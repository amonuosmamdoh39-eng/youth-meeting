// ======================================
// اجتماع شباب ثانوي - Supabase
// إدارة المخدومين + الحضور + الاجتماعات + أعياد الميلاد
// ======================================

const SUPABASE_URL = "https://mzxseuizayphhyzyluvq.supabase.co";
const SUPABASE_KEY = "sb_publishable_OMJjI1Qk2IHQ60lhclL0Xw_83RIqx3t";

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let data = {
  students: [],
  meetings: [],
  currentMeetingId: null
};

let refreshTimer = null;
let isRefreshing = false;
let editingStudentId = null;

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatDate(date) {
  if (!date) return "—";
  return new Date(date + "T00:00:00").toLocaleDateString("ar-EG");
}

function showMessage(message) {
  const element = document.getElementById("loginMessage");
  if (element) element.textContent = message;
}

function showApp(isLoggedIn) {
  const loginScreen = document.getElementById("loginScreen");
  const appShell = document.getElementById("appShell");
  if (loginScreen) loginScreen.style.display = isLoggedIn ? "none" : "flex";
  if (appShell) appShell.style.display = isLoggedIn ? "" : "none";
}

async function login() {
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;
  const button = document.getElementById("loginButton");

  if (!email || !password) {
    showMessage("اكتب البريد الإلكتروني وكلمة المرور.");
    return;
  }

  button.disabled = true;
  button.textContent = "جاري تسجيل الدخول...";
  showMessage("");

  try {
    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) {
      showMessage("تعذر تسجيل الدخول: " + error.message);
      return;
    }
    showApp(true);
    await startApp();
  } catch (error) {
    console.error(error);
    showMessage("حدث خطأ أثناء الاتصال. حاول مرة أخرى.");
  } finally {
    button.disabled = false;
    button.textContent = "تسجيل الدخول";
  }
}

async function logout() {
  stopSync();
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    alert("حدث خطأ أثناء تسجيل الخروج: " + error.message);
    return;
  }
  showApp(false);
  showMessage("");
}

async function checkSession() {
  try {
    const { data: sessionData, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    if (sessionData.session) {
      showApp(true);
      await startApp();
    } else {
      showApp(false);
    }
  } catch (error) {
    console.error(error);
    showApp(false);
    showMessage("تعذر الاتصال. حاول تحديث الصفحة.");
  }
}

async function loadData() {
  if (isRefreshing) return;
  isRefreshing = true;

  try {
    const [studentsResult, meetingsResult, attendanceResult] = await Promise.all([
      supabaseClient.from("students")
        .select("id,code,name,birth_date,phone,grade,stage,guardian_name,guardian_phone,is_active")
        .order("id"),
      supabaseClient.from("meetings")
        .select("id,meeting_date")
        .order("meeting_date", { ascending: false }),
      supabaseClient.from("attendance")
        .select("id,student_id,meeting_id,is_present")
    ]);

    if (studentsResult.error) throw studentsResult.error;
    if (meetingsResult.error) throw meetingsResult.error;
    if (attendanceResult.error) throw attendanceResult.error;

    data.students = (studentsResult.data || []).map(student => ({
      ...student,
      is_active: student.is_active !== false
    }));

    data.meetings = (meetingsResult.data || []).map(meeting => ({
      id: meeting.id,
      date: formatDate(meeting.meeting_date),
      attendance: {}
    }));

    attendanceResult.data.forEach(record => {
      const meeting = data.meetings.find(m => m.id === record.meeting_id);
      if (meeting) meeting.attendance[record.student_id] = record.is_present ? "present" : "absent";
    });

    if (data.meetings.length === 0) {
      const { error } = await supabaseClient.from("meetings").insert({ meeting_date: todayISO() });
      if (error) throw error;
      await loadDataWithoutCreating();
      return;
    }

    if (!data.meetings.some(m => m.id === data.currentMeetingId)) {
      data.currentMeetingId = data.meetings[0].id;
    }

    render();
  } catch (error) {
    console.error(error);
    alert("حدث خطأ أثناء تحميل البيانات: " + error.message);
  } finally {
    isRefreshing = false;
  }
}

async function loadDataWithoutCreating() {
  const [meetingsResult, attendanceResult] = await Promise.all([
    supabaseClient.from("meetings").select("id,meeting_date").order("meeting_date", { ascending: false }),
    supabaseClient.from("attendance").select("id,student_id,meeting_id,is_present")
  ]);
  if (meetingsResult.error) throw meetingsResult.error;
  if (attendanceResult.error) throw attendanceResult.error;

  data.meetings = meetingsResult.data.map(meeting => ({
    id: meeting.id,
    date: formatDate(meeting.meeting_date),
    attendance: {}
  }));
  data.currentMeetingId = data.meetings[0]?.id ?? null;

  attendanceResult.data.forEach(record => {
    const meeting = data.meetings.find(m => m.id === record.meeting_id);
    if (meeting) meeting.attendance[record.student_id] = record.is_present ? "present" : "absent";
  });
  render();
}

async function startApp() {
  await loadData();
  stopSync();
  refreshTimer = setInterval(() => loadData(), 10000);
}

function stopSync() {
  if (refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
}

function getStudentFormValues() {
  return {
    name: document.getElementById("studentName").value.trim(),
    birth_date: document.getElementById("birthDate").value || null,
    phone: document.getElementById("studentPhone").value.trim() || null,
    grade: document.getElementById("studentGrade").value.trim() || null,
    stage: document.getElementById("studentStage").value.trim() || null,
    guardian_name: document.getElementById("guardianName").value.trim() || null,
    guardian_phone: document.getElementById("guardianPhone").value.trim() || null,
    is_active: document.getElementById("studentActive").value === "true"
  };
}

function clearStudentForm() {
  document.getElementById("studentForm").reset();
  editingStudentId = null;
  document.getElementById("studentFormTitle").textContent = "إضافة مخدوم جديد";
  document.getElementById("saveStudentButton").textContent = "إضافة المخدوم";
  document.getElementById("cancelEditButton").hidden = true;
}

async function addStudent() {
  const values = getStudentFormValues();
  if (!values.name) {
    alert("من فضلك اكتب اسم المخدوم.");
    document.getElementById("studentName").focus();
    return;
  }

  const numbers = data.students.map(student => {
    const match = String(student.code || "").match(/^YS(\d+)$/);
    return match ? Number(match[1]) : 0;
  });
  const code = "YS" + String(Math.max(0, ...numbers) + 1).padStart(3, "0");

  const { error } = await supabaseClient.from("students").insert({ ...values, code });
  if (error) {
    alert(error.code === "23505"
      ? "الكود مستخدم بالفعل. حدّث الصفحة وحاول مرة أخرى."
      : "تعذر إضافة المخدوم: " + error.message);
    return;
  }

  clearStudentForm();
  await loadData();
  alert("تم إضافة المخدوم بنجاح. الكود: " + code);
}

function editStudent(studentId) {
  const student = data.students.find(s => s.id === studentId);
  if (!student) return;

  editingStudentId = studentId;
  document.getElementById("studentName").value = student.name || "";
  document.getElementById("birthDate").value = student.birth_date || "";
  document.getElementById("studentPhone").value = student.phone || "";
  document.getElementById("studentGrade").value = student.grade || "";
  document.getElementById("studentStage").value = student.stage || "";
  document.getElementById("guardianName").value = student.guardian_name || "";
  document.getElementById("guardianPhone").value = student.guardian_phone || "";
  document.getElementById("studentActive").value = student.is_active ? "true" : "false";

  document.getElementById("studentFormTitle").textContent = "تعديل بيانات: " + student.name;
  document.getElementById("saveStudentButton").textContent = "حفظ التعديلات";
  document.getElementById("cancelEditButton").hidden = false;
  document.getElementById("studentsPanel").scrollIntoView({ behavior: "smooth" });
}

async function saveStudentForm(event) {
  event.preventDefault();
  if (!editingStudentId) {
    await addStudent();
    return;
  }

  const values = getStudentFormValues();
  if (!values.name) {
    alert("من فضلك اكتب اسم المخدوم.");
    return;
  }

  const { error } = await supabaseClient.from("students").update(values).eq("id", editingStudentId);
  if (error) {
    alert("تعذر حفظ التعديلات: " + error.message);
    return;
  }

  clearStudentForm();
  await loadData();
  alert("تم تحديث بيانات المخدوم بنجاح.");
}

async function toggleStudentActive(studentId, isActive) {
  const { error } = await supabaseClient.from("students")
    .update({ is_active: isActive }).eq("id", studentId);
  if (error) {
    alert("تعذر تغيير الحالة: " + error.message);
    return;
  }
  await loadData();
}

async function toggleAttendance(studentId, isPresent) {
  const meeting = currentMeeting();
  if (!meeting) {
    alert("اختار اجتماع الأول.");
    return;
  }

  const { error } = await supabaseClient.from("attendance").upsert(
    { student_id: studentId, meeting_id: meeting.id, is_present: isPresent },
    { onConflict: "student_id,meeting_id" }
  );
  if (error) {
    alert("تعذر تسجيل الحالة: " + error.message);
    return;
  }
  await loadData();
}

async function deleteStudent(studentId) {
  const student = data.students.find(s => s.id === studentId);
  if (!student) return;

  if (!confirm("هل أنت متأكد من حذف المخدوم: " + student.name +
    "؟ سيتم حذف سجلات حضوره وغيابه أيضًا.")) return;

  const { error } = await supabaseClient.from("students").delete().eq("id", studentId);
  if (error) {
    alert("تعذر حذف المخدوم: " + error.message);
    return;
  }
  await loadData();
  alert("تم حذف المخدوم بنجاح.");
}

function currentMeeting() {
  return data.meetings.find(m => m.id === data.currentMeetingId);
}

async function newMeeting() {
  if (!confirm("هل تريد تسجيل اجتماع جديد بتاريخ اليوم؟")) return;

  const { data: meeting, error } = await supabaseClient.from("meetings")
    .insert({ meeting_date: todayISO() }).select("id").single();

  if (error) {
    alert("تعذر إنشاء الاجتماع: " + error.message);
    return;
  }
  data.currentMeetingId = meeting.id;
  await loadData();
}

function openMeeting(id) {
  data.currentMeetingId = id;
  render();
}

function makeText(tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = value;
  return element;
}

// عرض أعياد الميلاد التي توافق تاريخ اليوم (الشهر واليوم فقط)
function renderBirthdays() {
  const list = document.getElementById("birthdaysToday");
  const count = document.getElementById("birthdayCount");
  if (!list || !count) return;

  const todayMonthDay = todayISO().slice(5, 10);
  const birthdays = data.students.filter(student =>
    student.birth_date && String(student.birth_date).slice(5, 10) === todayMonthDay
  );

  count.textContent = birthdays.length;

  if (birthdays.length === 0) {
    list.innerHTML = "";
    list.appendChild(makeText("p", "birthday-empty", "لا توجد أعياد ميلاد اليوم 🎈"));
    return;
  }

  list.innerHTML = "";
  birthdays.forEach(student => {
    const card = document.createElement("div");
    card.className = "birthday-person";
    const name = makeText("strong", "birthday-name", "🎉 " + student.name);
    const date = makeText("span", "birthday-date", "عيد ميلاده النهارده 🎂");
    card.append(name, date);
    list.appendChild(card);
  });
}

function render() {
  renderBirthdays();

  const meeting = currentMeeting();
  if (!meeting) return;

  const searchElement = document.getElementById("search");
  const search = searchElement ? searchElement.value.trim().toLowerCase() : "";
  const activeStudents = data.students.filter(student => student.is_active);

  const presentCount = activeStudents.filter(student => meeting.attendance[student.id] === "present").length;
  const absentCount = activeStudents.length - presentCount;
  const percentage = activeStudents.length ? Math.round(presentCount / activeStudents.length * 100) : 0;

  document.getElementById("total").textContent = data.students.length;
  document.getElementById("present").textContent = presentCount;
  document.getElementById("absent").textContent = absentCount;
  document.getElementById("percentage").textContent = percentage + "%";
  document.getElementById("meetingDate").textContent = meeting.date;

  const list = document.getElementById("students");
  list.innerHTML = "";

  const filtered = data.students.filter(student =>
    (student.name || "").toLowerCase().includes(search) ||
    (student.code || "").toLowerCase().includes(search)
  );

  if (filtered.length === 0) {
    list.textContent = data.students.length ? "لا توجد أسماء مطابقة للبحث." : "لم تتم إضافة أي مخدوم حتى الآن.";
  }

  filtered.forEach(student => {
    const status = meeting.attendance[student.id] || "absent";
    const item = document.createElement("article");
    item.className = "student";

    const info = document.createElement("div");
    info.className = "student-info";
    info.append(
      makeText("strong", "student-name", student.name),
      makeText("span", "student-code", "الكود: " + student.code),
      makeText("span", "student-meta", [
        student.stage, student.grade, student.phone,
        student.birth_date ? "الميلاد: " + formatDate(student.birth_date) : ""
      ].filter(Boolean).join(" • ") || "لا توجد بيانات إضافية"),
      makeText("span", student.is_active ? "status-active" : "status-inactive",
        student.is_active ? "نشط" : "غير نشط")
    );

    const actions = document.createElement("div");
    actions.className = "student-actions";

    const editButton = makeText("button", "edit-button", "تعديل البيانات");
    editButton.type = "button";
    editButton.onclick = () => editStudent(student.id);

    const activeButton = makeText("button", "toggle-button",
      student.is_active ? "إيقاف النشاط" : "تفعيل");
    activeButton.type = "button";
    activeButton.onclick = () => toggleStudentActive(student.id, !student.is_active);

    const presentButton = makeText("button", "present-button", status === "present" ? "حضور ✓" : "حضور");
    presentButton.type = "button";
    if (status === "present") presentButton.classList.add("selected");
    presentButton.disabled = !student.is_active;
    presentButton.onclick = () => toggleAttendance(student.id, true);

    const absentButton = makeText("button", "absent-button", status === "absent" ? "غياب ✓" : "غياب");
    absentButton.type = "button";
    if (status === "absent") absentButton.classList.add("selected");
    absentButton.disabled = !student.is_active;
    absentButton.onclick = () => toggleAttendance(student.id, false);

    const deleteButton = makeText("button", "delete-button", "حذف");
    deleteButton.type = "button";
    deleteButton.onclick = () => deleteStudent(student.id);

    actions.append(editButton, activeButton, presentButton, absentButton, deleteButton);
    item.append(info, actions);
    list.appendChild(item);
  });

  const meetingsList = document.getElementById("meetings");
  meetingsList.innerHTML = "";
  data.meetings.forEach(m => {
    const row = document.createElement("div");
    row.className = "meeting-item";
    const count = Object.values(m.attendance).filter(value => value === "present").length;
    const label = makeText("span", "", m.date + " - الحضور: " + count);
    const button = makeText("button", "", m.id === data.currentMeetingId ? "الحالي" : "فتح الكشف");
    button.type = "button";
    button.onclick = () => openMeeting(m.id);
    row.append(label, button);
    meetingsList.appendChild(row);
  });
}

function exportReport() {
  const meeting = currentMeeting();
  if (!meeting) return;

  const rows = [["الكود", "الاسم", "الحالة", "تاريخ الميلاد", "التليفون", "الصف", "المرحلة", "ولي الأمر", "تليفون ولي الأمر", "الحالة العامة", "تاريخ الاجتماع"]];
  data.students.forEach(student => {
    rows.push([
      student.code, student.name,
      meeting.attendance[student.id] === "present" ? "حاضر" : "غائب",
      student.birth_date || "", student.phone || "", student.grade || "",
      student.stage || "", student.guardian_name || "", student.guardian_phone || "",
      student.is_active ? "نشط" : "غير نشط", meeting.date
    ]);
  });

  const csv = "\uFEFF" + rows.map(row =>
    row.map(value => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(",")
  ).join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "كشف-اجتماع-" + meeting.date + ".csv";
  link.click();
  URL.revokeObjectURL(url);
}

window.login = login;
window.logout = logout;
window.addStudent = addStudent;
window.saveStudentForm = saveStudentForm;
window.clearStudentForm = clearStudentForm;
window.newMeeting = newMeeting;
window.openMeeting = openMeeting;
window.toggleAttendance = toggleAttendance;
window.deleteStudent = deleteStudent;
window.editStudent = editStudent;
window.render = render;
window.exportReport = exportReport;

document.addEventListener("DOMContentLoaded", checkSession);
