  
// ======================================
// اجتماع شباب ثانوي - Supabase
// النسخة المصححة
// ======================================

const SUPABASE_URL = "https://mzxseuizayphhyzyluvq.supabase.co";
const SUPABASE_KEY = "sb_publishable_OMJjI1Qk2IHQ60lhclL0Xw_83RIqx3t";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

let data = {
  students: [],
  meetings: [],
  currentMeetingId: null
};

let refreshTimer = null;
let isRefreshing = false;

// ======================================
// أدوات مساعدة
// ======================================

function todayISO() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDate(date) {
  return new Date(date + "T00:00:00").toLocaleDateString("ar-EG");
}

function showMessage(message) {
  const element = document.getElementById("loginMessage");
  if (element) element.textContent = message;
}

function showApp(isLoggedIn) {
  const loginScreen = document.getElementById("loginScreen");
  const appShell = document.getElementById("appShell");

  if (loginScreen) {
    loginScreen.style.display = isLoggedIn ? "none" : "flex";
  }

  if (appShell) {
    appShell.style.display = isLoggedIn ? "" : "none";
  }
}

// ======================================
// تسجيل الدخول والخروج
// ======================================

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
    const { error } = await supabaseClient.auth.signInWithPassword({
      email,
      password
    });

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
    const { data: sessionData, error } =
      await supabaseClient.auth.getSession();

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

// ======================================
// تحميل البيانات من Supabase
// ======================================

async function loadData() {
  if (isRefreshing) return;

  isRefreshing = true;

  try {
    const [
      studentsResult,
      meetingsResult,
      attendanceResult
    ] = await Promise.all([
      supabaseClient
        .from("students")
        .select("id,code,name")
        .order("id"),

      supabaseClient
        .from("meetings")
        .select("id,meeting_date")
        .order("meeting_date", { ascending: false }),

      supabaseClient
        .from("attendance")
        .select("id,student_id,meeting_id,is_present")
    ]);

    if (studentsResult.error) throw studentsResult.error;
    if (meetingsResult.error) throw meetingsResult.error;
    if (attendanceResult.error) throw attendanceResult.error;

    data.students = studentsResult.data.map(student => ({
      id: student.id,
      name: student.name,
      code: student.code
    }));

    data.meetings = meetingsResult.data.map(meeting => ({
      id: meeting.id,
      date: formatDate(meeting.meeting_date),
      attendance: {}
    }));

    attendanceResult.data.forEach(record => {
      const meeting = data.meetings.find(
        m => m.id === record.meeting_id
      );

      if (meeting) {
        meeting.attendance[record.student_id] =
          record.is_present ? "present" : "absent";
      }
    });

    // إنشاء أول اجتماع إذا لم يوجد أي اجتماع
    if (data.meetings.length === 0) {
      const { error } = await supabaseClient
        .from("meetings")
        .insert({ meeting_date: todayISO() });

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

// تحميل البيانات بعد إنشاء أول اجتماع
async function loadDataWithoutCreating() {
  const { data: meetings, error } = await supabaseClient
    .from("meetings")
    .select("id,meeting_date")
    .order("meeting_date", { ascending: false });

  if (error) throw error;

  data.meetings = meetings.map(meeting => ({
    id: meeting.id,
    date: formatDate(meeting.meeting_date),
    attendance: {}
  }));

  data.currentMeetingId = data.meetings[0]?.id ?? null;

  const { data: attendance, error: attendanceError } =
    await supabaseClient
      .from("attendance")
      .select("id,student_id,meeting_id,is_present");

  if (attendanceError) throw attendanceError;

  attendance.forEach(record => {
    const meeting = data.meetings.find(
      m => m.id === record.meeting_id
    );

    if (meeting) {
      meeting.attendance[record.student_id] =
        record.is_present ? "present" : "absent";
    }
  });

  render();
}

// ======================================
// تشغيل المزامنة
// ======================================

async function startApp() {
  await loadData();

  stopSync();

  refreshTimer = setInterval(() => {
    loadData();
  }, 10000);
}

function stopSync() {
  if (refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
}

// ======================================
// إضافة مخدوم
// ======================================

async function addStudent() {
  const input = document.getElementById("name");
  const name = input.value.trim();

  if (!name) {
    alert("من فضلك اكتب اسم المخدوم.");
    return;
  }

  const numbers = data.students.map(student => {
    const match = student.code.match(/^YS(\d+)$/);
    return match ? Number(match[1]) : 0;
  });

  const nextCode = Math.max(0, ...numbers) + 1;
  const code = "YS" + String(nextCode).padStart(3, "0");

  const { error } = await supabaseClient
    .from("students")
    .insert({ name, code });

  if (error) {
    alert(
      error.code === "23505"
        ? "الكود مستخدم بالفعل. حدّث الصفحة وحاول مرة أخرى."
        : "تعذر إضافة المخدوم: " + error.message
    );
    return;
  }

  input.value = "";
  await loadData();

  alert("تم إضافة المخدوم بنجاح. الكود: " + code);
}

// ======================================
// تسجيل الحضور والغياب
// ======================================

async function toggleAttendance(studentId, isPresent) {
  const meeting = currentMeeting();

  if (!meeting) {
    alert("اختار اجتماع الأول.");
    return;
  }

  const { error } = await supabaseClient
    .from("attendance")
    .upsert(
      {
        student_id: studentId,
        meeting_id: meeting.id,
        is_present: isPresent
      },
      {
        onConflict: "student_id,meeting_id"
      }
    );

  if (error) {
    alert("تعذر تسجيل الحالة: " + error.message);
    return;
  }

  await loadData();
}

// ======================================
// حذف مخدوم
// ======================================

async function deleteStudent(studentId) {
  const student = data.students.find(
    s => s.id === studentId
  );

  if (!student) return;

  const confirmed = confirm(
    "هل أنت متأكد من حذف المخدوم: " +
    student.name +
    "؟\nسيتم حذف سجلات حضوره وغيابه أيضًا."
  );

  if (!confirmed) return;

  const { error } = await supabaseClient
    .from("students")
    .delete()
    .eq("id", studentId);

  if (error) {
    alert("تعذر حذف المخدوم: " + error.message);
    return;
  }

  await loadData();

  alert("تم حذف المخدوم بنجاح.");
}

// ======================================
// الاجتماعات
// ======================================

function currentMeeting() {
  return data.meetings.find(
    m => m.id === data.currentMeetingId
  );
}

async function newMeeting() {
  if (!confirm("هل تريد تسجيل اجتماع جديد بتاريخ اليوم؟")) {
    return;
  }

  const { data: meeting, error } = await supabaseClient
    .from("meetings")
    .insert({ meeting_date: todayISO() })
    .select("id")
    .single();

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

// ======================================
// عرض البيانات
// ======================================

function render() {
  const meeting = currentMeeting();
  if (!meeting) return;

  const searchElement = document.getElementById("search");
  const search = searchElement
    ? searchElement.value.trim().toLowerCase()
    : "";

  const presentCount = data.students.filter(
    student => meeting.attendance[student.id] === "present"
  ).length;

  const absentCount = data.students.length - presentCount;

  const percentage = data.students.length
    ? Math.round(presentCount / data.students.length * 100)
    : 0;

  document.getElementById("total").textContent =
    data.students.length;

  document.getElementById("present").textContent =
    presentCount;

  document.getElementById("absent").textContent =
    absentCount;

  document.getElementById("percentage").textContent =
    percentage + "%";

  document.getElementById("meetingDate").textContent =
    meeting.date;

  const list = document.getElementById("students");
  list.innerHTML = "";

  const filtered = data.students.filter(student =>
    student.name.toLowerCase().includes(search) ||
    student.code.toLowerCase().includes(search)
  );

  if (filtered.length === 0) {
    list.textContent = data.students.length
      ? "لا توجد أسماء مطابقة للبحث."
      : "لم تتم إضافة أي مخدوم حتى الآن.";
  }

  filtered.forEach(student => {
    const status =
      meeting.attendance[student.id] || "absent";

    const item = document.createElement("div");
    item.className = "student";

    const info = document.createElement("div");
    info.className = "student-info";

    const name = document.createElement("span");
    name.className = "student-name";
    name.textContent = student.name;

    const code = document.createElement("span");
    code.className = "student-code";
    code.textContent = student.code;

    info.append(name, code);

    const actions = document.createElement("div");
    actions.className = "student-actions";

    // زر الحضور
    const presentButton = document.createElement("button");
    presentButton.textContent =
      status === "present" ? "حضور ✓" : "حضور";
    presentButton.className = "present-button";

    if (status === "present") {
      presentButton.classList.add("selected");
    }

    presentButton.onclick = () =>
      toggleAttendance(student.id, true);

    // زر الغياب
    const absentButton = document.createElement("button");
    absentButton.textContent =
      status === "absent" ? "غياب ✓" : "غياب";
    absentButton.className = "absent-button";

    if (status === "absent") {
      absentButton.classList.add("selected");
    }

    absentButton.onclick = () =>
      toggleAttendance(student.id, false);

    // زر الحذف
    const deleteButton = document.createElement("button");
    deleteButton.textContent = "حذف";
    deleteButton.className = "delete-button";

    deleteButton.onclick = () =>
      deleteStudent(student.id);

    actions.append(
      presentButton,
      absentButton,
      deleteButton
    );

    item.append(info, actions);
    list.appendChild(item);
  });

  // عرض الاجتماعات
  const meetingsList = document.getElementById("meetings");
  meetingsList.innerHTML = "";

  data.meetings.forEach(m => {
    const row = document.createElement("div");
    row.className = "meeting-item";

    const label = document.createElement("span");

    const count = Object.values(m.attendance).filter(
      value => value === "present"
    ).length;

    label.textContent =
      m.date + " - الحضور: " + count;

    const button = document.createElement("button");
    button.textContent =
      m.id === data.currentMeetingId ? "الحالي" : "فتح الكشف";

    button.onclick = () => openMeeting(m.id);

    row.append(label, button);
    meetingsList.appendChild(row);
  });
}

// ======================================
// تصدير التقرير
// ======================================

function exportReport() {
  const meeting = currentMeeting();
  if (!meeting) return;

  const rows = [
    ["الكود", "الاسم", "الحالة", "تاريخ الاجتماع"]
  ];

  data.students.forEach(student => {
    rows.push([
      student.code,
      student.name,
      meeting.attendance[student.id] === "present"
        ? "حاضر"
        : "غائب",
      meeting.date
    ]);
  });

  const csv = "\uFEFF" + rows.map(row =>
    row.map(value =>
      '"' + String(value).replace(/"/g, '""') + '"'
    ).join(",")
  ).join("\n");

  const blob = new Blob([csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "كشف-اجتماع-" + meeting.date + ".csv";
  link.click();

  URL.revokeObjectURL(url);
}

// ======================================
// إتاحة الدوال لأزرار HTML
// ======================================

window.login = login;
window.logout = logout;
window.addStudent = addStudent;
window.newMeeting = newMeeting;
window.openMeeting = openMeeting;
window.toggleAttendance = toggleAttendance;
window.deleteStudent = deleteStudent;
window.render = render;
window.exportReport = exportReport;

// ======================================
// بداية التطبيق
// ======================================

document.addEventListener("DOMContentLoaded", checkSession);
