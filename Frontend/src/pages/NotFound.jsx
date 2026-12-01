import { Link } from "react-router-dom";

function NotFound() {
  return (
    <div className="page-container">
      <h1>404 - Page Not Found</h1>
      <Link to="/">Return to Dashboard</Link>
    </div>
  );
}

export default NotFound;