import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Plus,
  Trash as Trash2,
  PencilSimple as Pencil,
  X,
  WarningCircle as AlertCircle,
  CircleNotch as Loader
} from '@phosphor-icons/react';
import {
  subscribeToLearningLogs,
  createLearningLog,
  updateLearningLog,
  deleteLearningLog,
  DEFAULT_PAGE_SIZE,
  LEARNING_NOTE_MAX_LENGTH,
  LEARNING_SOURCE_MAX_LENGTH
} from '../services/learningLogService';

const COLOMBO_TIME_ZONE = 'Asia/Colombo';

const formatLearnedAt = (learnedAt) => {
  const date = learnedAt?.toDate ? learnedAt.toDate() : learnedAt ? new Date(learnedAt) : null;
  if (!date) return '';
  return date.toLocaleString('en-GB', {
    timeZone: COLOMBO_TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const emptyForm = { subject: '', chapter: '', note: '', source: '' };

const LearningLog = ({ subjects, onClose }) => {
  const [logs, setLogs] = useState([]);
  const [pageFull, setPageFull] = useState(false);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [subjectFilter, setSubjectFilter] = useState('');
  const [searchText, setSearchText] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingLogId, setEditingLogId] = useState(null);
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    setLoading(true);
    const unsubscribe = subscribeToLearningLogs({
      pageSize,
      onData: ({ logs: nextLogs, pageFull: full }) => {
        setLogs(nextLogs);
        setPageFull(full);
        setLoading(false);
      },
      onError: () => {
        setError('Could not load learning logs.');
        setLoading(false);
      }
    });
    return unsubscribe;
  }, [pageSize]);

  // Text search runs over the loaded bounded page only; Firestore has no
  // substring queries and this personal dataset stays small.
  const visibleLogs = useMemo(() => {
    const needle = searchText.trim().toLowerCase();
    return logs.filter(log => {
      if (subjectFilter && String(log.subjectId) !== subjectFilter) return false;
      if (!needle) return true;
      return (
        log.note?.toLowerCase().includes(needle) ||
        log.source?.toLowerCase().includes(needle) ||
        log.chapterName?.toLowerCase().includes(needle)
      );
    });
  }, [logs, subjectFilter, searchText]);

  const formSubject = subjects.find(subject => String(subject.id) === form.subject) ?? null;

  const startAdd = () => {
    setForm(emptyForm);
    setEditingLogId(null);
    setShowForm(true);
  };

  const startEdit = (log) => {
    setForm({
      subject: String(log.subjectId),
      chapter: log.chapterId !== null && log.chapterId !== undefined ? String(log.chapterId) : '',
      note: log.note ?? '',
      source: log.source ?? ''
    });
    setEditingLogId(log.id);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingLogId(null);
    setForm(emptyForm);
  };

  const submitForm = async () => {
    if (!form.subject || !form.note.trim()) return;
    setBusy(true);
    setError('');
    try {
      const payload = {
        subjects,
        subject: form.subject,
        chapter: form.chapter || null,
        note: form.note,
        source: form.source
      };
      if (editingLogId) {
        await updateLearningLog(editingLogId, payload);
      } else {
        await createLearningLog(payload);
      }
      closeForm();
    } catch (submitError) {
      setError(submitError?.message ?? 'Could not save the learning log.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (logId) => {
    setBusy(true);
    setError('');
    try {
      await deleteLearningLog(logId);
    } catch {
      setError('Could not delete the learning log.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl p-6 w-full max-w-3xl mx-4 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-800">Learning Log</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 transition-colors">
            <X size={24} />
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4 flex items-center">
            <AlertCircle size={20} className="text-red-600 mr-2" />
            <span className="text-red-700">{error}</span>
            <button onClick={() => setError('')} className="ml-auto text-red-400 hover:text-red-600">
              <X size={16} />
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-3 mb-6">
          <button
            onClick={startAdd}
            disabled={busy || subjects.length === 0}
            className="bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600 transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            <Plus size={16} />
            Add Entry
          </button>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-label="Filter by subject"
          >
            <option value="">All subjects</option>
            {subjects.map(subject => (
              <option key={subject.id} value={String(subject.id)}>{subject.name}</option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Search notes…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="flex-1 min-w-[160px] border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-label="Search learning logs"
          />
        </div>

        {subjects.length === 0 && (
          <p className="text-sm text-gray-500 mb-4">Add a subject first to start logging what you learn.</p>
        )}

        {showForm && (
          <div className="border border-blue-200 bg-blue-50 rounded-lg p-4 mb-6 space-y-3">
            <h3 className="font-semibold text-gray-800">{editingLogId ? 'Edit entry' : 'New entry'}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value, chapter: '' })}
                className="border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                aria-label="Subject"
              >
                <option value="">Select a subject</option>
                {subjects.map(subject => (
                  <option key={subject.id} value={String(subject.id)}>{subject.name}</option>
                ))}
              </select>
              <select
                value={form.chapter}
                onChange={(e) => setForm({ ...form, chapter: e.target.value })}
                disabled={!formSubject}
                className="border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                aria-label="Chapter (optional)"
              >
                <option value="">No specific chapter</option>
                {(formSubject?.chapters ?? []).map(chapter => (
                  <option key={chapter.id} value={String(chapter.id)}>{chapter.name}</option>
                ))}
              </select>
            </div>
            <textarea
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="What did you learn?"
              maxLength={LEARNING_NOTE_MAX_LENGTH}
              rows={3}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <input
              type="text"
              value={form.source}
              onChange={(e) => setForm({ ...form, source: e.target.value })}
              placeholder="Source (optional)"
              maxLength={LEARNING_SOURCE_MAX_LENGTH}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <div className="flex gap-3">
              <button
                onClick={submitForm}
                disabled={busy || !form.subject || !form.note.trim()}
                className="flex-1 bg-blue-500 text-white py-2 px-4 rounded-lg hover:bg-blue-600 transition-colors disabled:opacity-50"
              >
                {editingLogId ? 'Save Changes' : 'Add Entry'}
              </button>
              <button
                onClick={closeForm}
                className="flex-1 bg-gray-300 text-gray-700 py-2 px-4 rounded-lg hover:bg-gray-400 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="text-center py-8 text-gray-500">
            <Loader className="animate-spin mx-auto mb-2" size={32} />
            <p>Loading learning logs…</p>
          </div>
        ) : visibleLogs.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <BookOpen size={48} className="mx-auto mb-2 opacity-50" />
            <p>{logs.length === 0 ? 'Nothing logged yet. Capture what you learn as you go.' : 'No entries match your filters.'}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleLogs.map(log => (
              <div key={log.id} className="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 transition-colors">
                <div className="flex justify-between items-start gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700">
                        {log.subjectName}
                      </span>
                      {log.chapterName && (
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
                          {log.chapterName}
                        </span>
                      )}
                      <span className="text-xs text-gray-400">{formatLearnedAt(log.learnedAt)}</span>
                    </div>
                    <p className="text-gray-800 whitespace-pre-wrap">{log.note}</p>
                    {log.source && (
                      <p className="text-sm text-gray-500 mt-1">Source: {log.source}</p>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => startEdit(log)}
                      className="text-blue-500 hover:text-blue-700 p-2 transition-colors"
                      title="Edit entry"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      onClick={() => handleDelete(log.id)}
                      disabled={busy}
                      className="text-red-500 hover:text-red-700 p-2 transition-colors disabled:opacity-50"
                      title="Delete entry"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {pageFull && (
              <button
                onClick={() => setPageSize(size => size + DEFAULT_PAGE_SIZE)}
                className="w-full border border-gray-300 text-gray-600 py-2 rounded-lg hover:bg-gray-100 transition-colors"
              >
                Load more
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default LearningLog;
