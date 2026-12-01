import {
  Vote,
  Users,
  CheckCircle,
  Activity,
  ArrowUpRight,
} from "lucide-react";

const stats = [
  {
    title: "Total Elections",
    value: "08",
    icon: Vote,
    note: "Across the platform",
  },
  {
    title: "Registered Voters",
    value: "1,250",
    icon: Users,
    note: "Eligible wallets",
  },
  {
    title: "Votes Submitted",
    value: "845",
    icon: CheckCircle,
    note: "Recorded ballots",
  },
  {
    title: "Active Elections",
    value: "02",
    icon: Activity,
    note: "Currently running",
  },
];

function Dashboard() {
  return (
    <div className="page-container">
      <section className="page-heading">
        <div>
          <p className="eyebrow">OVERVIEW</p>
          <h1>Election Dashboard</h1>
          <p className="subtitle">
            Monitor elections and voting activity securely.
          </p>
        </div>

        <span className="date-label">Platform overview</span>
      </section>

      <section className="stats-grid">
        {stats.map((item) => {
          const Icon = item.icon;

          return (
            <div className="stat-card" key={item.title}>
              <div className="stat-top">
                <div className="stat-icon">
                  <Icon size={21} />
                </div>
                <ArrowUpRight size={18} className="muted-icon" />
              </div>

              <h2>{item.value}</h2>
              <p className="stat-title">{item.title}</p>
              <span className="stat-note">{item.note}</span>
            </div>
          );
        })}
      </section>

      <section className="content-card">
        <div className="section-heading">
          <div>
            <h2>Current Elections</h2>
            <p>Election activity and current status.</p>
          </div>
          <span className="status-badge">Demo data</span>
        </div>

        <div className="election-row">
          <div>
            <h3>Student Council Election 2026</h3>
            <p>Election ID: DEMO-001</p>
          </div>

          <span className="active-badge">Active</span>
        </div>
      </section>
    </div>
  );
}

export default Dashboard;