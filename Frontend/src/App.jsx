import { Routes, Route } from "react-router-dom";
import Navbar from "./components/layout/Navbar";

import Dashboard from "./pages/Dashboard";
import Elections from "./pages/Elections";
import Voting from "./pages/Voting";
import Results from "./pages/Results";
import Verification from "./pages/Verification";
import Admin from "./pages/Admin";
import NotFound from "./pages/NotFound";

function App() {
  return (
    <div className="app">
      <Navbar />

      <main className="main-content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/elections" element={<Elections />} />
          <Route path="/voting" element={<Voting />} />
          <Route path="/results" element={<Results />} />
          <Route path="/verification" element={<Verification />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </div>
  );
}

export default App;