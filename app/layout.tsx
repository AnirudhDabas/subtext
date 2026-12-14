import "./globals.css";
export const metadata = {
  title: "subtext | Video captions",
  description: "Captions that illustrate what is being said.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
