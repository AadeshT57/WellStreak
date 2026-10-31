import { Save, Settings } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Checkbox, Input } from '@/components/ui/primitives';
import { LoadingCards, PageHeader, QueryState } from '@/components/ui/states';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { relativeTime } from '@/lib/utils';

function SettingRow({ setting, readOnly }) {
  const [value, setValue] = useState(setting.value);
  const save = useAction(() => api.put(`/admin/settings/${setting.key}`, { value: typeof setting.value === 'number' ? Number(value) : value }), {
    invalidate: [['admin', 'settings'], ['platform-config']],
  });
  const dirty = value !== setting.value && String(value) !== String(setting.value);

  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{setting.label}</p>
        <p className="text-xs text-muted-foreground">
          <code>{setting.key}</code>
          {setting.updatedAt && ` · updated ${relativeTime(setting.updatedAt)}`}
        </p>
      </div>
      <div className="flex items-center gap-2 sm:w-96">
        {readOnly ? (
          <p className="text-sm text-muted-foreground">{typeof setting.value === 'boolean' ? (setting.value ? 'Enabled' : 'Disabled') : String(setting.value || '—')}</p>
        ) : typeof setting.value === 'boolean' ? (
          <Checkbox id={`setting-${setting.key}`} label={value ? 'Enabled' : 'Disabled'} checked={value} onChange={(e) => setValue(e.target.checked)} />
        ) : typeof setting.value === 'number' ? (
          <Input type="number" value={value} onChange={(e) => setValue(e.target.value)} className="w-28" aria-label={setting.label} />
        ) : (
          <Input value={value} onChange={(e) => setValue(e.target.value)} maxLength={300} placeholder="Empty — hidden" aria-label={setting.label} />
        )}
        {!readOnly && (
          <Button size="sm" className="ml-auto" disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>
            {!save.isPending && <Save />} Save
          </Button>
        )}
      </div>
    </div>
  );
}

export default function AdminSettingsPage() {
  const { user, adminCan } = useAuth();
  const readOnly = !adminCan('settings.manage');
  const query = useApi(['admin', 'settings'], '/admin/settings');
  return (
    <>
      <PageHeader title="Platform settings" description="Changes take effect immediately and are recorded in the audit log." />
      <QueryState query={query} loading={<LoadingCards count={1} />}>
        {(settings) => (
          <Card>
            <CardHeader>
              <CardTitle icon={Settings}>Configuration</CardTitle>
              <CardDescription>
                Signed in as {user?.email}. Secrets such as API keys are managed through environment variables, never here.
                {readOnly && ' You can view these settings; changing them requires the “Change platform settings” privilege.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-border">
              {settings.map((s) => (
                <SettingRow key={`${s.key}-${s.updatedAt}`} setting={s} readOnly={readOnly} />
              ))}
            </CardContent>
          </Card>
        )}
      </QueryState>
    </>
  );
}
