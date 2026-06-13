import { Building, ShieldAlert, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";

export default function ModuleComingSoon() {
  const [location] = useLocation();
  const isHR = location.includes('hr');
  
  return (
    <div className="h-[70vh] flex flex-col items-center justify-center text-center max-w-2xl mx-auto px-4">
      <div className="mb-6 relative">
        <div className="absolute inset-0 blur-xl opacity-30 bg-primary rounded-full scale-150"></div>
        <div className="relative bg-card p-6 rounded-2xl shadow-xl border">
          {isHR ? (
            <Building className="h-16 w-16 text-accent" />
          ) : (
            <ShieldAlert className="h-16 w-16 text-emerald-500" />
          )}
        </div>
      </div>
      
      <h1 className="text-4xl font-bold mb-4 tracking-tight">
        {isHR ? "HR & Admin" : "IT Operations"}
        <span className="ml-3 inline-block px-3 py-1 bg-muted text-sm font-semibold text-muted-foreground rounded-full align-middle">
          Coming Soon
        </span>
      </h1>
      
      <p className="text-xl text-muted-foreground mb-8">
        We're building the next module of the MyCPE ONE platform.
        <br/>Everything you need, in one unified workspace.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left w-full mb-10">
        {isHR ? (
          <>
            <div className="bg-card p-4 rounded-lg border shadow-sm flex items-start gap-3">
              <div className="mt-1 h-2 w-2 rounded-full bg-accent flex-shrink-0"></div>
              <div>
                <h3 className="font-semibold">Employee Directory</h3>
                <p className="text-sm text-muted-foreground mt-1">Unified profiles seamlessly connected to ATS candidate data.</p>
              </div>
            </div>
            <div className="bg-card p-4 rounded-lg border shadow-sm flex items-start gap-3">
              <div className="mt-1 h-2 w-2 rounded-full bg-accent flex-shrink-0"></div>
              <div>
                <h3 className="font-semibold">Leave & Attendance</h3>
                <p className="text-sm text-muted-foreground mt-1">Automated tracking, approval workflows, and holiday calendars.</p>
              </div>
            </div>
            <div className="bg-card p-4 rounded-lg border shadow-sm flex items-start gap-3">
              <div className="mt-1 h-2 w-2 rounded-full bg-accent flex-shrink-0"></div>
              <div>
                <h3 className="font-semibold">Performance Reviews</h3>
                <p className="text-sm text-muted-foreground mt-1">Goal tracking, 360 feedback, and continuous evaluation tools.</p>
              </div>
            </div>
            <div className="bg-card p-4 rounded-lg border shadow-sm flex items-start gap-3">
              <div className="mt-1 h-2 w-2 rounded-full bg-accent flex-shrink-0"></div>
              <div>
                <h3 className="font-semibold">Payroll Integration</h3>
                <p className="text-sm text-muted-foreground mt-1">Sync attendance data directly to your preferred payroll provider.</p>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="bg-card p-4 rounded-lg border shadow-sm flex items-start gap-3">
              <div className="mt-1 h-2 w-2 rounded-full bg-emerald-500 flex-shrink-0"></div>
              <div>
                <h3 className="font-semibold">Asset Management</h3>
                <p className="text-sm text-muted-foreground mt-1">Track laptops, monitors, and devices assigned to employees.</p>
              </div>
            </div>
            <div className="bg-card p-4 rounded-lg border shadow-sm flex items-start gap-3">
              <div className="mt-1 h-2 w-2 rounded-full bg-emerald-500 flex-shrink-0"></div>
              <div>
                <h3 className="font-semibold">Access Control</h3>
                <p className="text-sm text-muted-foreground mt-1">Automated provisioning and offboarding for SaaS applications.</p>
              </div>
            </div>
            <div className="bg-card p-4 rounded-lg border shadow-sm flex items-start gap-3">
              <div className="mt-1 h-2 w-2 rounded-full bg-emerald-500 flex-shrink-0"></div>
              <div>
                <h3 className="font-semibold">IT Ticketing</h3>
                <p className="text-sm text-muted-foreground mt-1">Internal helpdesk tightly integrated with employee profiles.</p>
              </div>
            </div>
            <div className="bg-card p-4 rounded-lg border shadow-sm flex items-start gap-3">
              <div className="mt-1 h-2 w-2 rounded-full bg-emerald-500 flex-shrink-0"></div>
              <div>
                <h3 className="font-semibold">License Optimization</h3>
                <p className="text-sm text-muted-foreground mt-1">Discover unused software seats and optimize IT spend.</p>
              </div>
            </div>
          </>
        )}
      </div>

      <Button size="lg" className="rounded-full px-8 shadow-md">
        <Rocket className="mr-2 h-5 w-5" /> Notify Me When Live
      </Button>
    </div>
  );
}
