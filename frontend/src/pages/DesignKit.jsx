/**
 * Development-only gallery of the Campus Desk design system (route /design, not shipped to production builds).
 */
import React, { useState } from 'react';
import { Inbox, Plus } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import {
  Badge, Button, Dialog, Drawer, EmptyState, Field, InlineError, Input, Kbd, PageHeader, PriorityDot,
  RowSkeleton, Segmented, Select, StatusPill, Textarea, ToastProvider, useToast,
} from '../components/ui';

const STATUSES = ['SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'ESCALATED', 'RESOLVED', 'CLOSED'];
const PRIORITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

function Block({ title, children }) {
  return (
    <section className="border-b border-line px-4 py-6 sm:px-6">
      <h2 className="mb-4 text-[11px] font-medium uppercase tracking-wider text-muted">{title}</h2>
      <div className="flex flex-wrap items-start gap-3">{children}</div>
    </section>
  );
}

function Kit() {
  const { preference, setTheme } = useTheme();
  const toast = useToast();
  const [seg, setSeg] = useState('open');
  const [drawer, setDrawer] = useState(false);
  const [dialog, setDialog] = useState(false);

  return (
    <div className="cd-root min-h-screen">
      <PageHeader
        title="Design kit"
        meta="Campus Desk components"
        actions={
          <>
            <Segmented
              size="sm"
              aria-label="Theme"
              value={preference}
              onChange={setTheme}
              options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'Auto' }]}
            />
            <Button variant="primary" size="sm" icon={Plus}>New request</Button>
          </>
        }
      />

      <Block title="Buttons">
        <Button variant="primary">Primary</Button>
        <Button>Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger">Danger</Button>
        <Button loading>Saving</Button>
        <Button disabled>Disabled</Button>
        <Button size="sm">Small</Button>
        <Button size="lg" variant="primary">Large</Button>
      </Block>

      <Block title="Status and priority">
        {STATUSES.map((s) => <StatusPill key={s} status={s} />)}
        <div className="flex w-full flex-wrap gap-4">
          {PRIORITIES.map((p) => <PriorityDot key={p} priority={p} showLabel />)}
        </div>
        <Badge tone="accent">Electrical</Badge>
        <Kbd>⌘</Kbd><Kbd>K</Kbd>
      </Block>

      <Block title="Fields">
        <div className="grid w-full max-w-xl gap-4 sm:grid-cols-2">
          <Field label="Title" hint="One short line"><Input placeholder="Fan not working" /></Field>
          <Field label="Trade"><Select defaultValue="e"><option value="e">Electrical</option><option value="p">Plumbing</option></Select></Field>
          <Field label="Email" error="Use your institute address"><Input defaultValue="aarav@gmail.com" /></Field>
          <Field label="Details" className="sm:col-span-2"><Textarea placeholder="What needs repair?" /></Field>
        </div>
      </Block>

      <Block title="Segmented">
        <Segmented
          aria-label="Filter"
          value={seg}
          onChange={setSeg}
          options={[{ value: 'open', label: 'Open', count: 9 }, { value: 'risk', label: 'At risk', count: 2 }, { value: 'all', label: 'All', count: 31 }]}
        />
      </Block>

      <Block title="Overlays and toasts">
        <Button onClick={() => setDrawer(true)}>Open drawer</Button>
        <Button onClick={() => setDialog(true)}>Open dialog</Button>
        <Button onClick={() => toast.success('Request filed. Code TICK-1ZE2')}>Success toast</Button>
        <Button onClick={() => toast.error('Could not reach the server. Try again.')}>Error toast</Button>
      </Block>

      <Block title="States">
        <div className="w-full max-w-2xl overflow-hidden rounded-[10px] border border-line"><RowSkeleton rows={3} /></div>
        <div className="w-full max-w-2xl rounded-[10px] border border-line">
          <EmptyState icon={Inbox} title="No requests yet" body="Report a problem and follow it here from triage to repair." action={<Button variant="primary" size="sm" icon={Plus}>New request</Button>} />
        </div>
        <InlineError className="w-full max-w-2xl" title="Could not load tickets" body="The server did not answer in time." action={<Button size="sm">Retry</Button>} />
      </Block>

      <Drawer open={drawer} onClose={() => setDrawer(false)} title="Socket sparking near bed" footer={<Button variant="primary" onClick={() => setDrawer(false)}>Done</Button>}>
        <div className="space-y-3 p-5 text-[13px] text-muted">
          <div className="flex items-center gap-2"><PriorityDot priority="CRITICAL" showLabel /><StatusPill status="IN_PROGRESS" /></div>
          <p>Press Escape or click outside to close. Focus stays inside while open and returns afterwards.</p>
          <Field label="Comment"><Textarea rows={3} placeholder="Add a note" /></Field>
        </div>
      </Drawer>
      <Dialog open={dialog} onClose={() => setDialog(false)} title="Reassign squad" footer={<><Button onClick={() => setDialog(false)}>Cancel</Button><Button variant="primary" onClick={() => setDialog(false)}>Reassign</Button></>}>
        <Field label="Squad"><Select defaultValue="1"><option value="1">Substation High-Voltage Team</option><option value="2">Water Supply Emergency Team</option></Select></Field>
      </Dialog>
    </div>
  );
}

export default function DesignKit() {
  return (
    <ToastProvider>
      <Kit />
    </ToastProvider>
  );
}
