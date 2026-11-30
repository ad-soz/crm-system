import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { fetchReleases, createRelease, deleteRelease } from '@/lib/api';
import { Release } from '@/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function Releases() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newVersion, setNewVersion] = useState('');

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['releases', page],
    queryFn: () => fetchReleases(undefined, undefined, page, 20),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName || !newVersion) return;
    setCreating(true);
    try {
      await createRelease({ name: newName, version: newVersion });
      setNewName('');
      setNewVersion('');
      setCreating(false);
      refetch();
    } catch (err) {
      setCreating(false);
      alert('Failed to create release');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this release?')) return;
    try {
      await deleteRelease(id);
      refetch();
    } catch (err) {
      alert('Failed to delete release');
    }
  };

  const releases = data?.data?.data || [];
  const total = data?.data?.total || 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Releases</h1>
        <Button onClick={() => navigate('/releases/new')} variant="default">
          New Release
        </Button>
      </div>

      {/* Quick create form */}
      <form onSubmit={handleCreate} className="rounded border border-slate-300 bg-white p-4">
        <div className="grid grid-cols-3 gap-4">
          <input
            type="text"
            placeholder="Release name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="rounded border border-slate-300 px-3 py-2"
          />
          <input
            type="text"
            placeholder="Version (e.g., 1.0.0)"
            value={newVersion}
            onChange={(e) => setNewVersion(e.target.value)}
            className="rounded border border-slate-300 px-3 py-2"
          />
          <Button type="submit" variant="default" disabled={creating}>
            {creating ? 'Creating...' : 'Create'}
          </Button>
        </div>
      </form>

      {/* Releases table */}
      {isLoading ? (
        <div>Loading...</div>
      ) : releases.length === 0 ? (
        <div className="rounded border border-slate-300 bg-slate-50 p-8 text-center text-slate-600">
          No releases yet. Create one to get started.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-50">
                <th className="px-4 py-3 text-left font-semibold">Name</th>
                <th className="px-4 py-3 text-left font-semibold">Version</th>
                <th className="px-4 py-3 text-left font-semibold">Status</th>
                <th className="px-4 py-3 text-left font-semibold">Tests</th>
                <th className="px-4 py-3 text-left font-semibold">Gates</th>
                <th className="px-4 py-3 text-left font-semibold">Created</th>
                <th className="px-4 py-3 text-left font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {releases.map((release: Release) => (
                <tr key={release.id} className="border-b border-slate-200 hover:bg-slate-50">
                  <td
                    className="cursor-pointer px-4 py-3 font-semibold text-blue-600 hover:underline"
                    onClick={() => navigate(`/releases/${release.id}`)}
                  >
                    {release.name}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{release.version}</td>
                  <td className="px-4 py-3">
                    <Badge color={release.status === 'planning' ? 'secondary' : release.status === 'in-progress' ? 'info' : 'success'}>
                      {release.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{release.testResults?.length || 0}</td>
                  <td className="px-4 py-3 text-slate-600">{release.approvalGates?.length || 0}</td>
                  <td className="px-4 py-3 text-slate-600 text-sm">{new Date(release.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleDelete(release.id)}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {total > 20 && (
        <div className="flex items-center justify-center gap-4">
          <button
            onClick={() => setPage(Math.max(1, page - 1))}
            disabled={page === 1}
            className="rounded border border-slate-300 px-4 py-2 disabled:opacity-50"
          >
            Previous
          </button>
          <span>
            Page {page} of {Math.ceil(total / 20)}
          </span>
          <button
            onClick={() => setPage(page + 1)}
            disabled={page >= Math.ceil(total / 20)}
            className="rounded border border-slate-300 px-4 py-2 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
