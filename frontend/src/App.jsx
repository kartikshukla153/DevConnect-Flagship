import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";

const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Feed = lazy(() => import("./pages/Feed"));
const Messages = lazy(() => import("./pages/Messages"));
const Notifications = lazy(() => import("./pages/Notifications"));
const Developers = lazy(() => import("./pages/Developers"));
const PublicProfile = lazy(() => import("./pages/PublicProfile"));
const Profile = lazy(() => import("./pages/Profile"));
const CreateProfile = lazy(() => import("./pages/CreateProfile"));
const AddExperience = lazy(() => import("./pages/AddExperience"));
const AIArchitect = lazy(() => import("./pages/AIArchitect"));
const RepositoryPage = lazy(() => import("./pages/RepositoryPage"));
const Projects = lazy(() => import("./pages/Projects"));
const ProjectDetails = lazy(() => import("./pages/ProjectDetails"));
const ProjectWorkspace = lazy(() => import("./pages/ProjectWorkspace"));
const CreateProject = lazy(() => import("./pages/CreateProject"));
const AIReview = lazy(() => import("./pages/AIReview"));
import ProtectedRoute from "./routes/ProtectedRoute";
import useAuth from "./hooks/useAuth";
import AppLayout from "./layout/AppLayout";
const Connections = lazy(() => import("./pages/Connections"));
function ProtectedLayout({ children }) {
  return (
    <ProtectedRoute>
      <AppLayout>{children}</AppLayout>
    </ProtectedRoute>
  );
}

function App() {
  const { isAuthenticated } = useAuth();

  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-slate-400">Loading DevConnect…</div>}>
    <Routes>
      <Route
        path="/"
        element={
          isAuthenticated ? (
            <Navigate to="/dashboard" replace />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route
        path="/dashboard"
        element={
          <ProtectedLayout>
            <Dashboard />
          </ProtectedLayout>
        }
      />

      <Route
        path="/feed"
        element={
          <ProtectedLayout>
            <Feed />
          </ProtectedLayout>
        }
      />

      <Route
        path="/messages"
        element={
          <ProtectedLayout>
            <Messages />
          </ProtectedLayout>
        }
      />

      <Route
        path="/developers"
        element={
          <ProtectedLayout>
            <Developers />
          </ProtectedLayout>
        }
      />
<Route
  path="/connections"
  element={
    <ProtectedLayout>
      <Connections />
    </ProtectedLayout>
  }
/>
      <Route
        path="/developers/:userId"
        element={
          <ProtectedLayout>
            <PublicProfile />
          </ProtectedLayout>
        }
      />

      <Route
        path="/profile"
        element={
          <ProtectedLayout>
            <Profile />
          </ProtectedLayout>
        }
      />

      <Route
        path="/notifications"
        element={
          <ProtectedLayout>
            <Notifications />
          </ProtectedLayout>
        }
      />

      <Route
        path="/workspace/:id"
        element={
          <ProtectedLayout>
            <ProjectWorkspace />
          </ProtectedLayout>
        }
      />

      {/* NEW REPOSITORY PAGE */}
     <Route
  path="/projects/:id/repository"
  element={
    <ProtectedLayout>
      <RepositoryPage />
    </ProtectedLayout>
  }
/>

      <Route
        path="/projects"
        element={
          <ProtectedLayout>
            <Projects />
          </ProtectedLayout>
        }
      />

      <Route
        path="/projects/create"
        element={
          <ProtectedLayout>
            <CreateProject />
          </ProtectedLayout>
        }
      />

      <Route
        path="/projects/:id"
        element={
          <ProtectedLayout>
            <ProjectDetails />
          </ProtectedLayout>
        }
      />

      <Route
        path="/create-profile"
        element={
          <ProtectedLayout>
            <CreateProfile />
          </ProtectedLayout>
        }
      />

      <Route
        path="/add-experience"
        element={
          <ProtectedLayout>
            <AddExperience />
          </ProtectedLayout>
        }
      />

<Route
  path="/repository/:id"
  element={
    <ProtectedLayout>
      <RepositoryPage />
    </ProtectedLayout>
  }
/>

      <Route
        path="/ai"
        element={
          <ProtectedLayout>
            <AIArchitect />
          </ProtectedLayout>
        }
      />
      <Route
  path="/ai-review"
  element={
    <ProtectedLayout>
      <AIReview />
    </ProtectedLayout>
  }
/>

      <Route
        path="*"
        element={
          <Navigate
            to={isAuthenticated ? "/dashboard" : "/login"}
            replace
          />
        }
      />
    </Routes>
    </Suspense>
  );
}

export default App;