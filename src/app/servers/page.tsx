import Breadcrumb from "@/components/Layout/Breadcrumb";
import ExplorePageLinks from "@/components/Layout/ExplorePageLinks";
import ServerList from "@/components/Servers/ServerList";
import VIPServerNotice from "@/components/ui/VIPServerNotice";

export default function ServersPage() {
  return (
    <main className="text-primary-text min-h-screen">
      <div className="container mx-auto mb-8 px-4">
        <Breadcrumb />
        <div className="mb-6">
          <h1 className="page-heading mb-2">Private Servers</h1>
          <p className="text-secondary-text mb-3">
            Browse Roblox Jailbreak private servers shared by the community.
          </p>
          <ExplorePageLinks
            label="Related server pages"
            links={[
              { href: "/robberies", title: "Robbery Tracker" },
              { href: "/bounties", title: "Bounty Tracker" },
            ]}
          />
        </div>
        <VIPServerNotice className="mb-6" />
        <ServerList />
      </div>
    </main>
  );
}
