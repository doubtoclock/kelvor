import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="lost">
      <h1 className="wide">Off the board.</h1>
      <p className="lead">This page has rolled into a pocket. It happens.</p>
      <p><Link className="btn" href="/">Back to the board</Link></p>
    </main>
  );
}
