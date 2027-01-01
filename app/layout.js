import 'maplibre-gl/dist/maplibre-gl.css';
import './globals.css';
import SiteAnalytics from '../components/SiteAnalytics';

export const metadata = {
  title: 'TripPigeon',
  description: 'Collect your travel goals on a cartoon world map',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        {children}
        <SiteAnalytics />
      </body>
    </html>
  );
}
