import { BrowserRouter, useLocation } from "react-router-dom";
import AuthProvider from "./auth/AuthProvider";
import Footer from "./components/Footer/Footer";
import Header from "./components/Header/Header";
import PageSeo from "./components/PageSeo/PageSeo";
import MaintenanceBar from "./portal/maintenance/MaintenanceBar";
import AppRoutes from "./routes/AppRoutes";
import { useSiteIcon } from "./siteContent/useSiteIcon";

// The portal has its own top bar and menu, so hide the public header and footer there.
// Exported for the build's pre-written pages (prerender.tsx), which render it on the server.
export const Layout = () => {
  const { pathname } = useLocation();
  const isPortal = pathname.startsWith("/portal");
  useSiteIcon(); // the school's logo on the browser tab, on the website and in the portal

  if (isPortal)
    return (
      <>
        <PageSeo />
        <AppRoutes />
      </>
    );

  return (
    <>
      <PageSeo />
      {pathname !== "/login" && <MaintenanceBar />}
      <Header />
      <main>
        <AppRoutes />
      </main>
      <Footer />
    </>
  );
};

const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <Layout />
    </AuthProvider>
  </BrowserRouter>
);

export default App;
