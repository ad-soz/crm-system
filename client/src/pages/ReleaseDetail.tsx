import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchRelease, updateRelease, createTestResult, createApprovalGate, deleteTestResult, deleteApprovalGate } from '@/lib/api';
import { Release, TestResult, ApprovalGate } from '@/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function ReleaseDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const [decision, setDecision] = useState('');
  const [testName, setTestName] = useState('');
  const [testStatus, setTestStatus] = useState('pass');
  const [gateType, setGateType] = useState('security');
  const [gateStatus, setGateStatus] = useState('pending');
  const [saving, setSaving] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['release', id],
    queryFn: () => fetchRelease(id!),
    enabled: !!id,
  });

  const release = data?.data as Release | undefined;

  const handleUpdateRelease = async () => {
    if (!release) return;
    setSaving(true);
    try {
      await updateRelease(id!, {
        status: status || release.status,
        goNoGoDecision: decision || release.goNoGoDecision || undefined,
      });
      setStatus('');
      setDecision('');
      refetch();
    } catch (err) {
      alert('Failed to update release');
    } finally {
      setSaving(false);
    }
  };

  const handleAddTest = async () => {
    if (!testName) return;
    try {
      await createTestResult({ releaseId: id!, testName, status: testStatus });
      setTestName('');
      setTestStatus('pass');
      refetch();
    } catch (err) {
      alert('Failed to add test');
    }
  };

  const handleAddGate = async () => {
    try {
      await createApprovalGate({ releaseId: id!, gateType, status: gateStatus });
      setGateType('security');
      setGateStatus('pending');
      refetch();
    } catch (err) {
      alert('Failed to add gate');
    }
  };

  const handleDeleteTest = async (testId: string) => {
    if (!confirm('Delete test result?')) return;
    try {
      await deleteTestResult(testId);
      refetch();
    } catch (err) {
      alert('Failed to delete test');
    }
  };

  const handleDeleteGate = async (gateId: string) => {
    if (!confirm('Delete approval gate?')) return;
    try {
      await deleteApprovalGate(gateId);
      refetch();
    } catch (err) {
      alert('Failed to delete gate');
    }
  };

  if (isLoading) return <div>Loading...</div>;
  if (!release) return <div>Release not found</div>;

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">{release.name}</h1>
          <p className="text-slate-600">v{release.version}</p>
        </div>
        <Button variant="secondary" onClick={() => navigate('/releases')}>
          Back
        </Button>
      </div>

      {/* Release status section */}
      <div className="rounded border border-slate-300 bg-white p-6">
        <h2 className="mb-4 text-xl font-semibold">Release Details</h2>
        <div className="grid grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-slate-700">Status</label>
            <select
              value={status || release.status}
              onChange={(e) => setStatus(e.target.value)}
              className="mt-1 rounded border border-slate-300 px-3 py-2 w-full"
            >
              <option value="planning">Planning</option>
              <option value="in-progress">In Progress</option>
              <option value="released">Released</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Go/No-Go Decision</label>
            <select
              value={decision || release.goNoGoDecision || ''}
              onChange={(e) => setDecision(e.target.value)}
              className="mt-1 rounded border border-slate-300 px-3 py-2 w-full"
            >
              <option value="">—</option>
              <option value="go">Go</option>
              <option value="no-go">No-Go</option>
            </select>
          </div>
        </div>
        <Button onClick={handleUpdateRelease} variant="default" className="mt-4" disabled={saving}>
          {saving ? 'Saving...' : 'Save'}
        </Button>
      </div>

      {/* Test results section */}
      <div className="rounded border border-slate-300 bg-white p-6">
        <h2 className="mb-4 text-xl font-semibold">Test Results ({release.testResults?.length || 0})</h2>
        <div className="mb-6 grid grid-cols-3 gap-4">
          <input
            type="text"
            placeholder="Test name"
            value={testName}
            onChange={(e) => setTestName(e.target.value)}
            className="rounded border border-slate-300 px-3 py-2"
          />
          <select
            value={testStatus}
            onChange={(e) => setTestStatus(e.target.value)}
            className="rounded border border-slate-300 px-3 py-2"
          >
            <option value="pass">Pass</option>
            <option value="fail">Fail</option>
            <option value="pending">Pending</option>
          </select>
          <Button onClick={handleAddTest} variant="default">
            Add Test
          </Button>
        </div>
        {release.testResults && release.testResults.length > 0 ? (
          <div className="space-y-2">
            {release.testResults.map((test: TestResult) => (
              <div key={test.id} className="flex items-center justify-between rounded bg-slate-50 p-3">
                <div>
                  <p className="font-medium">{test.testName}</p>
                  <p className="text-sm text-slate-600">{test.errorMessage}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge color={test.status === 'pass' ? 'success' : test.status === 'fail' ? 'destructive' : 'secondary'}>
                    {test.status}
                  </Badge>
                  <button onClick={() => handleDeleteTest(test.id)} className="text-xs text-red-600 hover:underline">
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-slate-600">No test results yet.</p>
        )}
      </div>

      {/* Approval gates section */}
      <div className="rounded border border-slate-300 bg-white p-6">
        <h2 className="mb-4 text-xl font-semibold">Approval Gates ({release.approvalGates?.length || 0})</h2>
        <div className="mb-6 grid grid-cols-3 gap-4">
          <select
            value={gateType}
            onChange={(e) => setGateType(e.target.value)}
            className="rounded border border-slate-300 px-3 py-2"
          >
            <option value="security">Security</option>
            <option value="performance">Performance</option>
            <option value="compliance">Compliance</option>
            <option value="qa">QA</option>
          </select>
          <select
            value={gateStatus}
            onChange={(e) => setGateStatus(e.target.value)}
            className="rounded border border-slate-300 px-3 py-2"
          >
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
          <Button onClick={handleAddGate} variant="default">
            Add Gate
          </Button>
        </div>
        {release.approvalGates && release.approvalGates.length > 0 ? (
          <div className="space-y-2">
            {release.approvalGates.map((gate: ApprovalGate) => (
              <div key={gate.id} className="flex items-center justify-between rounded bg-slate-50 p-3">
                <div>
                  <p className="font-medium text-slate-900">{gate.gateType}</p>
                  {gate.comments && <p className="text-sm text-slate-600">{gate.comments}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    color={
                      gate.status === 'approved'
                        ? 'success'
                        : gate.status === 'rejected'
                          ? 'destructive'
                          : 'secondary'
                    }
                  >
                    {gate.status}
                  </Badge>
                  <button onClick={() => handleDeleteGate(gate.id)} className="text-xs text-red-600 hover:underline">
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-slate-600">No approval gates yet.</p>
        )}
      </div>
    </div>
  );
}
