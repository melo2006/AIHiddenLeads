import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Cloud,
  Loader2,
  PlugZap,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  activateSalesforceConnection,
  deleteSalesforceConnection,
  listSalesforceConnections,
  saveSalesforceConnection,
  testSalesforceConnection,
  type SalesforceConnectionView,
} from "@/lib/salesforceConnections";

// The Salesforce section of the admin pages (2026-12-11, Ron's
// order): the connection lives inside the app — visible, testable,
// swappable — instead of only in server env vars. The Consumer Key
// and Secret are stored encrypted by the salesforce-connections edge
// function and only ever shown here as their last 4 characters.

const SETUP_STEPS: string[] = [
  "Sign in to the Salesforce org you want to connect, in your browser.",
  "Click the gear icon at the top right, then Setup.",
  "In the Quick Find box on the left, type External Client App, then click External Client App Manager.",
  "Click New External Client App, top right.",
  "Give it a name (for example “AiHiddenLeads”), put your email as the contact email, and leave Distribution as it is.",
  "Tick Enable OAuth. If Salesforce asks for a Callback URL, put https://aihiddenleads.com — our connection never sends a browser there; the field just has to be filled in.",
  "Tick Enable Client Credentials Flow, then Save.",
  "Open the app again and click Policies. Under OAuth Policies, tick Enable Client Credentials Flow there too, and in Run As (Username) pick the user this connection should act as — normally yourself. Save.",
  "Back on the app's Settings tab, click Consumer Key and Secret. Salesforce emails you a verification code — enter it, then copy the Consumer Key and the Consumer Secret. (Salesforce sometimes takes a couple of minutes to switch a new app on; if the test below fails right away, wait two minutes and try again.)",
  "Paste the two values into the form on this page, with the org's address — the address in your browser while you are signed in to Salesforce — and a name for the connection, then press Save connection. We test the sign-in before anything is stored: if Salesforce refuses, nothing is saved and you will see why, in plain words.",
  "Press Test connection any time to re-check. A good test shows the org's name and how much of its daily API allowance is left.",
];

interface FormState {
  id: string | null;
  label: string;
  instanceUrl: string;
  username: string;
  consumerKey: string;
  consumerSecret: string;
  activate: boolean;
}

const blankForm: FormState = {
  id: null,
  label: "",
  instanceUrl: "",
  username: "",
  consumerKey: "",
  consumerSecret: "",
  activate: false,
};

const fmtDateTime = (d: string | null) =>
  d
    ? new Date(d).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : null;

function TestSummary({ c }: { c: SalesforceConnectionView }) {
  if (c.lastTestOk === null || !c.lastTestAt) {
    return <p className="text-sm text-muted-foreground">Not tested yet — press Test connection.</p>;
  }
  const when = fmtDateTime(c.lastTestAt);
  if (!c.lastTestOk) {
    return (
      <p className="flex items-start gap-2 text-sm text-destructive">
        <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Last test failed {when}: {c.lastTestDetail?.error || "Salesforce refused the connection."}
        </span>
      </p>
    );
  }
  const d = c.lastTestDetail;
  const used =
    typeof d?.apiDailyMax === "number" && typeof d?.apiRemaining === "number"
      ? d.apiDailyMax - d.apiRemaining
      : null;
  return (
    <div className="space-y-1 text-sm">
      <p className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>
          Connected{when ? ` — tested ${when}` : ""}
          {d?.orgName ? (
            <>
              {" "}to <strong>{d.orgName}</strong>
              {d.orgType ? ` (${d.orgType})` : ""}
            </>
          ) : null}
        </span>
      </p>
      {used !== null && d ? (
        <p className="text-muted-foreground">
          API allowance: {used.toLocaleString()} of {d.apiDailyMax!.toLocaleString()} calls used in
          the last 24 hours ({d.apiRemaining!.toLocaleString()} left).
        </p>
      ) : null}
    </div>
  );
}

export default function SalesforceConnectionsView() {
  const [connections, setConnections] = useState<SalesforceConnectionView[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(blankForm);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const { connections: rows } = await listSalesforceConnections();
      setConnections(rows);
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load the Salesforce connections.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const startEdit = (c: SalesforceConnectionView) => {
    setForm({
      id: c.id,
      label: c.label,
      instanceUrl: c.instanceUrl,
      username: c.username,
      consumerKey: "",
      consumerSecret: "",
      activate: false,
    });
    document.getElementById("salesforce-connection-form")?.scrollIntoView({ behavior: "smooth" });
  };

  const onSave = async () => {
    setSaving(true);
    try {
      const { connections: rows } = await saveSalesforceConnection({
        id: form.id ?? undefined,
        label: form.label,
        instanceUrl: form.instanceUrl,
        username: form.username,
        consumerKey: form.consumerKey,
        consumerSecret: form.consumerSecret,
        activate: form.id ? undefined : form.activate,
      });
      setConnections(rows);
      setForm(blankForm);
      toast.success(
        form.id
          ? "Connection updated — the new details were tested against Salesforce first."
          : "Connection saved — it was tested against Salesforce first.",
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the connection.");
    } finally {
      setSaving(false);
    }
  };

  const onTest = async (c: SalesforceConnectionView) => {
    setBusyId(c.id);
    try {
      const { result, connection } = await testSalesforceConnection(c.id);
      setConnections((prev) => prev.map((row) => (row.id === c.id ? connection : row)));
      if (result.ok) {
        toast.success(
          `Connected to ${result.orgName || "Salesforce"}${result.orgType ? ` (${result.orgType})` : ""}.`,
        );
      } else {
        toast.error(result.error || "The test failed.");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The test could not run.");
    } finally {
      setBusyId(null);
    }
  };

  const onActivate = async (c: SalesforceConnectionView) => {
    setBusyId(c.id);
    try {
      const { connections: rows } = await activateSalesforceConnection(c.id);
      setConnections(rows);
      toast.success(`“${c.label}” is now the active Salesforce connection.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not switch the active connection.");
    } finally {
      setBusyId(null);
    }
  };

  const onDelete = async (c: SalesforceConnectionView) => {
    setBusyId(c.id);
    try {
      const { connections: rows } = await deleteSalesforceConnection(c.id);
      setConnections(rows);
      if (form.id === c.id) setForm(blankForm);
      toast.success(`“${c.label}” was deleted.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete the connection.");
    } finally {
      setBusyId(null);
    }
  };

  const editing = connections.find((c) => c.id === form.id) ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <Cloud className="h-5 w-5" /> Salesforce
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          This is where Aspen's live Salesforce lookup gets its sign-in. When a connected demo needs
          a part number checked or a case opened, the assistant signs in to the <em>active</em>{" "}
          connection below — no Salesforce password is ever involved.
        </p>
      </div>

      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="flex items-start gap-3 pt-6">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <p className="text-sm">
            <strong>This connection never uses your Salesforce password</strong> — there is no
            password field here on purpose. The Consumer Key and Consumer Secret <em>are</em> the
            credential: anyone holding them can sign in to the org as the Run-As user. That is why
            they are stored encrypted, and why this page only ever shows their last 4 characters.
          </p>
        </CardContent>
      </Card>

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading connections…
        </p>
      ) : loadError ? (
        <Card>
          <CardContent className="space-y-3 pt-6">
            <p className="text-sm text-destructive">{loadError}</p>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : connections.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            No Salesforce connection is saved yet. Add the first one with the form below — the steps
            further down walk you through getting its key and secret out of Salesforce.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {connections.map((c) => (
            <Card key={c.id}>
              <CardHeader className="pb-3">
                <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                  {c.label}
                  {c.isActive ? (
                    <Badge>Active — the assistant uses this one</Badge>
                  ) : (
                    <Badge variant="outline">Saved</Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                  <div className="flex gap-2">
                    <dt className="text-muted-foreground">Org address:</dt>
                    <dd className="break-all">{c.instanceUrl}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="text-muted-foreground">Runs as:</dt>
                    <dd className="break-all">{c.username || "—"}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="text-muted-foreground">Consumer Key:</dt>
                    <dd>••••••••{c.keyLast4}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="text-muted-foreground">Consumer Secret:</dt>
                    <dd>••••••••{c.secretLast4}</dd>
                  </div>
                </dl>
                <TestSummary c={c} />
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === c.id}
                    onClick={() => void onTest(c)}
                  >
                    {busyId === c.id ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <PlugZap className="mr-2 h-4 w-4" />
                    )}
                    Test connection
                  </Button>
                  {!c.isActive && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === c.id}
                      onClick={() => void onActivate(c)}
                    >
                      Make active
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => startEdit(c)}>
                    Edit
                  </Button>
                  {!c.isActive && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          disabled={busyId === c.id}
                        >
                          <Trash2 className="mr-1 h-4 w-4" /> Delete
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete “{c.label}”?</AlertDialogTitle>
                          <AlertDialogDescription>
                            The saved key and secret are erased. The assistant keeps using the
                            active connection, so nothing breaks — but you would have to paste the
                            values again to reconnect this org.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Keep it</AlertDialogCancel>
                          <AlertDialogAction onClick={() => void onDelete(c)}>
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card id="salesforce-connection-form">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            {editing ? (
              <>
                <Save className="h-4 w-4" /> Edit “{editing.label}”
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" /> Add a Salesforce connection
              </>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="sf-label">Name for this connection</Label>
              <Input
                id="sf-label"
                placeholder="e.g. Meridian demo — Developer Edition"
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sf-url">Org address (instance URL)</Label>
              <Input
                id="sf-url"
                placeholder="https://your-org.my.salesforce.com"
                value={form.instanceUrl}
                onChange={(e) => setForm({ ...form, instanceUrl: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sf-username">Run-As username</Label>
              <Input
                id="sf-username"
                placeholder="The user picked in the app's Policies"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sf-key">Consumer Key</Label>
              <Input
                id="sf-key"
                type="password"
                autoComplete="off"
                placeholder={editing ? `Leave blank to keep ••••${editing.keyLast4}` : "Paste from Salesforce"}
                value={form.consumerKey}
                onChange={(e) => setForm({ ...form, consumerKey: e.target.value })}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="sf-secret">Consumer Secret</Label>
              <Input
                id="sf-secret"
                type="password"
                autoComplete="off"
                placeholder={editing ? `Leave blank to keep ••••${editing.secretLast4}` : "Paste from Salesforce"}
                value={form.consumerSecret}
                onChange={(e) => setForm({ ...form, consumerSecret: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Saving tests the sign-in against Salesforce first — if it fails, nothing is stored
                and you see Salesforce's reason in plain words. Changing the key or secret means
                typing the new value; a blank field keeps what is saved.
              </p>
            </div>
          </div>
          {!editing && connections.length > 0 && (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={form.activate}
                onCheckedChange={(v) => setForm({ ...form, activate: v === true })}
              />
              Make this the active connection (the assistant starts using it right away)
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void onSave()} disabled={saving}>
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              {saving ? "Testing with Salesforce, then saving…" : "Save connection"}
            </Button>
            {editing && (
              <Button variant="ghost" onClick={() => setForm(blankForm)} disabled={saving}>
                Cancel editing
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">How to connect a Salesforce org — step by step</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            {SETUP_STEPS.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-muted-foreground">
            One connected app is one door into the whole org — every account, contact, product and
            case the Run-As user can see. You only repeat these steps when you connect a{" "}
            <em>different</em> org.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
