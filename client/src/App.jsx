import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './app/AuthContext.jsx';
import { FeedbackProvider } from './app/FeedbackContext.jsx';
import Layout from './components/Layout.jsx';
import { Skeleton } from './components/ui.jsx';

const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const loadPeople = () => import('./pages/PeoplePages.jsx');
const loadAcademics = () => import('./pages/AcademicsPages.jsx');
const loadFees = () => import('./pages/FeesPages.jsx');
const AttendancePage = lazy(() => import('./pages/AttendancePage.jsx'));
const TimetablePage = lazy(() => import('./pages/TimetablePage.jsx'));
const ResultsPage = lazy(() => import('./pages/ResultsPage.jsx'));
const ReportsPage = lazy(() => import('./pages/ReportsPage.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'));

// Named exports from grouped page modules, resolved through lazy wrappers.
const StudentsPage = lazy(() => loadPeople().then((m) => ({ default: m.StudentsPage })));
const StudentDetailPage = lazy(() => loadPeople().then((m) => ({ default: m.StudentDetailPage })));
const TeachersPage = lazy(() => loadPeople().then((m) => ({ default: m.TeachersPage })));
const TeacherDetailPage = lazy(() => loadPeople().then((m) => ({ default: m.TeacherDetailPage })));
const CoursesPage = lazy(() => loadAcademics().then((m) => ({ default: m.CoursesPage })));
const CourseDetailPage = lazy(() => loadAcademics().then((m) => ({ default: m.CourseDetailPage })));
const ClassesPage = lazy(() => loadAcademics().then((m) => ({ default: m.ClassesPage })));
const FeesPage = lazy(() => loadFees().then((m) => ({ default: m.FeesPage })));
const FeeDetailPage = lazy(() => loadFees().then((m) => ({ default: m.FeeDetailPage })));

function RequireAuth({ children, roles }) {
  const { user } = useAuth();
  const location = useLocation();
  if (user === undefined) {
    return (
      <main className="login-shell">
        <Skeleton rows={4} label="Checking your session" />
      </main>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

function AppRoutes() {
  return (
    <Suspense
      fallback={
        <div className="page-loading">
          <Skeleton rows={6} label="Loading page" />
        </div>
      }
    >
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <RequireAuth>
              <Layout />
            </RequireAuth>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route
            path="/students"
            element={
              <RequireAuth roles={['admin', 'teacher']}>
                <StudentsPage />
              </RequireAuth>
            }
          />
          <Route path="/students/:id" element={<StudentDetailPage />} />
          <Route
            path="/teachers"
            element={
              <RequireAuth roles={['admin']}>
                <TeachersPage />
              </RequireAuth>
            }
          />
          <Route path="/teachers/:id" element={<TeacherDetailPage />} />
          <Route path="/courses" element={<CoursesPage />} />
          <Route path="/courses/:id" element={<CourseDetailPage />} />
          <Route
            path="/classes"
            element={
              <RequireAuth roles={['admin', 'teacher']}>
                <ClassesPage />
              </RequireAuth>
            }
          />
          <Route path="/attendance" element={<AttendancePage />} />
          <Route
            path="/fees"
            element={
              <RequireAuth roles={['admin', 'student']}>
                <FeesPage />
              </RequireAuth>
            }
          />
          <Route
            path="/fees/:id"
            element={
              <RequireAuth roles={['admin', 'student']}>
                <FeeDetailPage />
              </RequireAuth>
            }
          />
          <Route path="/timetable" element={<TimetablePage />} />
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <FeedbackProvider>
        <AppRoutes />
      </FeedbackProvider>
    </AuthProvider>
  );
}
