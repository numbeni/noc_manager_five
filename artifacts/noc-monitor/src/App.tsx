import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { ThemeProvider } from "@/theme/ThemeProvider";
import { ThemeBridge } from "@/theme/ThemeBridge";
import NotFound from "@/pages/not-found";
import { Layout } from "@/components/layout";

// Pages
import Dashboard from "@/pages/dashboard";
import ChartsStatusPage from "@/pages/charts-status";
import SiteDetail from "@/pages/site-detail";
import Incidents from "@/pages/incidents";
import IncidentDetail from "@/pages/incident-detail";
import AddSite from "@/pages/add-site";
import LogsPage from "@/pages/logs";
import ConsolePage from "@/pages/console";
import DnsResolversPage from "@/pages/dns-resolvers";
import SettingsPage from "@/pages/settings";

const queryClient = new QueryClient();

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/charts-status" component={ChartsStatusPage} />
        <Route path="/sites/:id" component={SiteDetail} />
        <Route path="/incidents" component={Incidents} />
        <Route path="/incidents/:id" component={IncidentDetail} />
        <Route path="/add-site" component={AddSite} />
        <Route path="/logs" component={LogsPage} />
        <Route path="/console" component={ConsolePage} />
        <Route path="/dns-resolvers" component={DnsResolversPage} />
        <Route path="/settings" component={SettingsPage} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <LanguageProvider>
          <TooltipProvider>
            <ThemeBridge />
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <Router />
            </WouterRouter>
            <Toaster />
          </TooltipProvider>
        </LanguageProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
