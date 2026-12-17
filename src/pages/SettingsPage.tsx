import { insertOpenStage } from '../utils/dealStageOrder';
import React, { useState, useEffect, useRef } from 'react';
import { crmService, settingsApi } from '../services/crmService';
import { CRMSettings, SourceTypeOption, LeadScoringRule, ScoreCategory } from '../types/crm';
import { Save, AlertCircle, Edit2, Archive, Plus, Trash2, Loader2, Zap, Trophy, ShieldCheck, ToggleLeft, ToggleRight, X, Check, RefreshCw } from 'lucide-react';
import { Banner, toast, SettingsPageTemplate, Button, IconButton, TextField, Select, Card, ColorPicker, Grid, GridItem, Badge, DataTable } from '@so360/design-system';
import { StageStatusSelect } from '../components/common/StageStatusSelect';
import { useShellBridge } from '@so360/shell-context';
import DealNamingSettingsTab from './components/settings/DealNamingSettingsTab';
import AssignmentRulesSettingsTab from './components/settings/AssignmentRulesSettingsTab';
import LossReasonsSettingsTab from './components/settings/LossReasonsSettingsTab';
import LeadRatingSettingsTab from './components/settings/LeadRatingSettingsTab';
import DuplicateRulesSettingsTab from './components/settings/DuplicateRulesSettingsTab';
import QuoteApprovalSettingsTab from './components/settings/QuoteApprovalSettingsTab';
import TaskReminderSettingsTab from './components/settings/TaskReminderSettingsTab';
import SalesCommissionSettingsTab from './components/settings/SalesCommissionSettingsTab';
import LeadTemperatureSettingsCard from './components/settings/LeadTemperatureSettingsCard';
import { useCrmFeatureFlag, useCrmFlagsLoaded, RE_FLAGS } from '../hooks/useCrmFeatureFlag';
import { DL_CUSTOM_FIELDS_FLAG } from '../components/customFields/DlCustomFieldsPanel';

type SettingsTab = 'pipeline' | 'lead-stages' | 'custom-fields' | 'sources' | 'scoring' | 'deal-naming' | 'assignment' | 'sales-commission' | 'loss-reasons' | 'lead-rating' | 'duplicate-rules' | 'quote-approvals' | 'task-reminders';

// Activity types available for scoring rules
const SCOREABLE_ACTIVITY_TYPES = [
    { value: 'CALL',    label: 'Call' },
    { value: 'MEETING', label: 'Meeting' },
    { value: 'EMAIL',   label: 'Email' },
    { value: 'TASK',    label: 'Task' },
];

// Standard lead fields available for field rules
const STANDARD_LEAD_FIELDS = [
    { value: 'company_name', label: 'Company Name', fieldType: 'text' },
    { value: 'email',        label: 'Email',         fieldType: 'text' },
    { value: 'phone',        label: 'Phone',         fieldType: 'text' },
    { value: 'first_name',   label: 'First Name',    fieldType: 'text' },
    { value: 'last_name',    label: 'Last Name',     fieldType: 'text' },
    { value: 'source',       label: 'Source',        fieldType: 'text' },
];

// Conditions available per field type
function getConditions(ruleType: string, fieldType?: string) {
    if (ruleType === 'source') {
        return [
            { value: 'equals',      label: 'Equals' },
            { value: 'not_equals',  label: 'Not Equals' },
            { value: 'contains',    label: 'Contains' },
            { value: 'not_contains',label: 'Does Not Contain' },
        ];
    }
    if (ruleType === 'activity') {
        return [
            { value: 'is_not_empty', label: 'Has Occurred' },
            { value: 'is_empty',     label: 'Has Not Occurred' },
        ];
    }
    if (fieldType === 'number' || fieldType === 'NUMBER') {
        return [
            { value: 'equals',       label: 'Equals' },
            { value: 'not_equals',   label: 'Not Equals' },
            { value: 'greater_than', label: 'Greater Than' },
            { value: 'less_than',    label: 'Less Than' },
        ];
    }
    if (fieldType === 'SELECT' || fieldType === 'select') {
        return [
            { value: 'equals',     label: 'Equals' },
            { value: 'not_equals', label: 'Not Equals' },
        ];
    }
    // Default: text
    return [
        { value: 'equals',       label: 'Equals' },
        { value: 'not_equals',   label: 'Not Equals' },
        { value: 'contains',     label: 'Contains' },
        { value: 'not_contains', label: 'Does Not Contain' },
        { value: 'is_empty',     label: 'Is Empty' },
        { value: 'is_not_empty', label: 'Is Not Empty' },
    ];
}

const BLANK_RULE: Partial<LeadScoringRule> = {
    name: '',
    rule_type: 'source',
    target_field: '',
    condition: 'equals',
    value: '',
    score_points: 10,
    is_active: true,
    priority: 0,
};

const SettingsPage = ({ onOpenIcps, onOpenDataSettings, onOpenEstimator, onOpenFlow }: { onOpenIcps?: () => void; onOpenDataSettings?: () => void; onOpenEstimator?: () => void; onOpenFlow?: () => void } = {}) => {
    const shell = useShellBridge();
    const icpEnabled = useCrmFeatureFlag('submodule:crm:icp_manager');
    const estimatorEnabled = useCrmFeatureFlag('submodule:crm:proposal_estimator');
    const canWriteSettings = (shell?.effectiveFlagsLoaded !== false) && (shell?.isFeatureEnabled?.('submodule:crm:settings') ?? true);
    const dlCustomFields = useCrmFeatureFlag(DL_CUSTOM_FIELDS_FLAG);
    const assignmentEnabled = useCrmFeatureFlag(RE_FLAGS.LEAD_ASSIGNMENT);
    const lossReasonsEnabled = useCrmFeatureFlag('submodule:crm:loss_reasons');
    const leadRatingEnabled = useCrmFeatureFlag('submodule:crm:lead_rating');
    const duplicateRulesEnabled = useCrmFeatureFlag('submodule:crm:duplicate_rules');
    const quoteApprovalsEnabled = useCrmFeatureFlag('submodule:crm:quote_approvals');
    const taskRemindersEnabled = useCrmFeatureFlag('submodule:crm:task_reminders');
    const commissionsEnabled = useCrmFeatureFlag(RE_FLAGS.COMMISSIONS);
    const unitAllocationEnabled = useCrmFeatureFlag(RE_FLAGS.UNIT_ALLOCATION);
    const salesSettingsEnabled = commissionsEnabled || unitAllocationEnabled;
    const leadTemperatureEnabled = useCrmFeatureFlag(RE_FLAGS.LEAD_TEMPERATURE);
    // Flag on: deal stages are Flow states, shown read-only (same pattern as Lead stages).
    const dealStagesFromFlow = useCrmFeatureFlag(RE_FLAGS.DEAL_STAGES_FROM_FLOW);
    // While flags load the flag reads off: never show the editable legacy form then.
    const flagsLoaded = useCrmFlagsLoaded();
    const [settings, setSettings] = useState<CRMSettings | null>(null);
    const [activeTab, setActiveTab] = useState<SettingsTab>('pipeline');
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isDirty, setIsDirty] = useState(false);
    // JSON snapshot of `settings` as last persisted (initial fetch, or last fully
    // successful save). Compared against the live `settings` object to drive the
    // dirty indicator — see the effect below.
    const savedSnapshotRef = useRef<string | null>(null);
    // Value each stage-name field held when it gained focus, so Escape can revert it.
    const stageNameOnFocus = useRef<Record<number, string>>({});

    const [sourceTypes, setSourceTypes] = useState<SourceTypeOption[]>([]);
    const [newSourceLabel, setNewSourceLabel] = useState('');
    const [isAddingSource, setIsAddingSource] = useState(false);

    // ── Scoring state ──────────────────────────────────────────────────────────
    const [scoringRules, setScoringRules] = useState<LeadScoringRule[]>([]);
    const [scoreCategories, setScoreCategories] = useState<ScoreCategory[]>([]);
    const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
    const [isAddingRule, setIsAddingRule] = useState(false);
    const [draftRule, setDraftRule] = useState<Partial<LeadScoringRule>>(BLANK_RULE);
    const [isSavingRule, setIsSavingRule] = useState(false);
    const [isRecalculating, setIsRecalculating] = useState(false);

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const data = await crmService.getSettings();
                setSettings(data);
                savedSnapshotRef.current = JSON.stringify(data);
                setSourceTypes(data.source_type_options ?? []);
                setScoringRules(data.lead_scoring ?? []);
                setScoreCategories(data.score_categories ?? []);
            } catch (error) {
                console.error('Failed to fetch settings', error);
            } finally {
                setIsLoading(false);
            }
        };
        fetchSettings();
    }, []);

    // Dirty flag: true whenever `settings` (Pipeline, Custom Fields, Deal Naming —
    // everything routed through handleSave) has diverged from the last-persisted
    // snapshot. Lead Scoring / Lead Source Types save through their own API calls
    // immediately and never touch `settings`, so they correctly stay outside this.
    useEffect(() => {
        if (!settings || savedSnapshotRef.current === null) {
            setIsDirty(false);
            return;
        }
        setIsDirty(JSON.stringify(settings) !== savedSnapshotRef.current);
    }, [settings]);

    const slugify = (text: string) =>
        text.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

    const handleAddSourceType = async () => {
        const label = newSourceLabel.trim();
        if (!label) return;
        const value = slugify(label);
        setIsAddingSource(true);
        try {
            const created = await settingsApi.sourceTypes.create({ label, value });
            setSourceTypes(prev => [...prev, created]);
            setNewSourceLabel('');
            toast.success('Source type added');
        } catch {
            toast.error('Failed to add source type');
        } finally {
            setIsAddingSource(false);
        }
    };

    const handleToggleSourceActive = async (option: SourceTypeOption) => {
        try {
            const updated = await settingsApi.sourceTypes.update(option.id, { is_active: !option.is_active });
            setSourceTypes(prev => prev.map(o => o.id === option.id ? updated : o));
        } catch {
            toast.error('Failed to update source type');
        }
    };

    const handleDeleteSourceType = async (id: string) => {
        try {
            await settingsApi.sourceTypes.delete(id);
            setSourceTypes(prev => prev.filter(o => o.id !== id));
            toast.success('Source type deleted');
        } catch {
            toast.error('Cannot delete system source type');
        }
    };

    // ── Scoring rule handlers ──────────────────────────────────────────────────

    const getFieldType = (ruleType: string, targetField: string): string => {
        if (ruleType !== 'field') return 'text';
        const std = STANDARD_LEAD_FIELDS.find(f => f.value === targetField);
        if (std) return std.fieldType;
        const custom = settings?.lead_custom_fields?.find(f => f.id === targetField);
        return custom?.type || custom?.field_type || 'text';
    };

    const handleStartAddRule = () => {
        setDraftRule({ ...BLANK_RULE, priority: scoringRules.length });
        setIsAddingRule(true);
        setEditingRuleId(null);
    };

    const handleStartEditRule = (rule: LeadScoringRule) => {
        setDraftRule({ ...rule });
        setEditingRuleId(rule.id);
        setIsAddingRule(false);
    };

    const handleCancelRuleEdit = () => {
        setEditingRuleId(null);
        setIsAddingRule(false);
        setDraftRule(BLANK_RULE);
    };

    const handleSaveNewRule = async () => {
        if (!draftRule.name?.trim() || !draftRule.target_field) {
            toast.error('Rule name and target field are required');
            return;
        }
        setIsSavingRule(true);
        try {
            const created = await settingsApi.scoringRules.create(draftRule as Omit<LeadScoringRule, 'id'>);
            setScoringRules(prev => [...prev, created]);
            setIsAddingRule(false);
            setDraftRule(BLANK_RULE);
            toast.success('Scoring rule created');
        } catch {
            toast.error('Failed to create scoring rule');
        } finally {
            setIsSavingRule(false);
        }
    };

    const handleSaveRuleEdit = async () => {
        if (!editingRuleId || !draftRule.name?.trim() || !draftRule.target_field) {
            toast.error('Rule name and target field are required');
            return;
        }
        setIsSavingRule(true);
        try {
            const updated = await settingsApi.scoringRules.update(editingRuleId, draftRule);
            setScoringRules(prev => prev.map(r => r.id === editingRuleId ? updated : r));
            setEditingRuleId(null);
            setDraftRule(BLANK_RULE);
            toast.success('Scoring rule updated');
        } catch {
            toast.error('Failed to update scoring rule');
        } finally {
            setIsSavingRule(false);
        }
    };

    const handleToggleRuleActive = async (rule: LeadScoringRule) => {
        try {
            const updated = await settingsApi.scoringRules.update(rule.id, { is_active: !rule.is_active });
            setScoringRules(prev => prev.map(r => r.id === rule.id ? updated : r));
        } catch {
            toast.error('Failed to update rule');
        }
    };

    const handleDeleteRule = async (id: string) => {
        try {
            await settingsApi.scoringRules.delete(id);
            setScoringRules(prev => prev.filter(r => r.id !== id));
            if (editingRuleId === id) handleCancelRuleEdit();
            toast.success('Scoring rule deleted');
        } catch {
            toast.error('Failed to delete scoring rule');
        }
    };

    const handleRecalculateScores = async () => {
        setIsRecalculating(true);
        try {
            const result = await settingsApi.scoringRules.recalculate();
            const count = result?.recalculated ?? 0;
            if (count === 0) {
                toast.success('Scores recalculated — no active leads found or no active rules.');
            } else {
                toast.success(`Lead scores recalculated successfully. ${count} lead(s) updated.`);
            }
        } catch {
            toast.error('Failed to recalculate lead scores');
        } finally {
            setIsRecalculating(false);
        }
    };

    const handleUpdateCategory = async (cat: ScoreCategory, data: Partial<ScoreCategory>) => {
        try {
            const updated = await settingsApi.scoreCategories.update(cat.id, data);
            setScoreCategories(prev => prev.map(c => c.id === cat.id ? updated : c));
        } catch {
            toast.error('Failed to update score band');
        }
    };

    const getRuleConditionLabel = (rule: LeadScoringRule): string => {
        const ft = getFieldType(rule.rule_type, rule.target_field);
        const conditions = getConditions(rule.rule_type, ft);
        const cond = conditions.find(c => c.value === rule.condition)?.label || rule.condition;
        const noValue = ['is_empty', 'is_not_empty'].includes(rule.condition);
        if (noValue) return cond;
        if (rule.rule_type === 'source') {
            // Source rules match against the selected Source option (target_field)
            const sourceLabel = sourceTypes.find(s => s.value === rule.target_field)?.label || rule.target_field || rule.value;
            return `${cond} "${sourceLabel}"`;
        }
        return `${cond} "${rule.value}"`;
    };

    const getTargetLabel = (rule: LeadScoringRule): string => {
        if (rule.rule_type === 'source') {
            return sourceTypes.find(s => s.value === rule.target_field)?.label || rule.target_field;
        }
        if (rule.rule_type === 'activity') {
            return SCOREABLE_ACTIVITY_TYPES.find(a => a.value === rule.target_field)?.label || rule.target_field;
        }
        const std = STANDARD_LEAD_FIELDS.find(f => f.value === rule.target_field);
        if (std) return std.label;
        return settings?.lead_custom_fields?.find(f => f.id === rule.target_field)?.label || rule.target_field;
    };

    const handleSave = async () => {
        if (!settings) return;
        setIsSaving(true);
        // Each category saves independently (see crmService.updateSettings) so a
        // failure in one doesn't block the others — Deal Naming follows the same
        // pattern here via its own endpoint, since it isn't part of the unified
        // settings payload. Previously this tab had its own Save button/API call
        // that the top button never triggered (task c23baf51); the tab now only
        // lifts state via onChange and relies entirely on this button to persist.
        let settingsError: Error | null = null;
        try {
            await crmService.updateSettings(settings);
        } catch (error) {
            console.error('Failed to save settings', error);
            settingsError = error instanceof Error ? error : new Error('Error saving settings.');
        }

        let dealNamingFailed = false;
        let savedDealNaming = settings.deal_naming;
        if (settings.deal_naming) {
            try {
                savedDealNaming = await crmService.updateDealNamingSettings(settings.deal_naming);
                setSettings(s => s ? { ...s, deal_naming: savedDealNaming } : s);
            } catch {
                dealNamingFailed = true;
            }
        }

        if (settingsError && dealNamingFailed) {
            toast.error(`${settingsError.message} Deal Naming also failed to save.`);
        } else if (settingsError) {
            toast.error(settingsError.message);
        } else if (dealNamingFailed) {
            toast.error('Failed to save: Deal Naming');
        } else {
            // Full success — the dirty snapshot must reflect what was actually
            // persisted (deal_naming may have come back transformed by the API),
            // not the in-flight `settings` closure. Set isDirty explicitly rather
            // than relying on the settings-keyed effect: when deal_naming is absent
            // the success path never calls setSettings, so `settings`'s reference
            // never changes and the effect would never rerun.
            savedSnapshotRef.current = JSON.stringify({ ...settings, deal_naming: savedDealNaming });
            setIsDirty(false);
            toast.success('Configuration saved!');
        }
        setIsSaving(false);
    };

    const addStage = () => {
        if (!settings) return;
        const newStage = {
            id: `st-${Date.now()}`,
            name: 'New Stage',
            type: 'OPEN' as const
        };
        setSettings({
            ...settings,
            deal_stages: insertOpenStage(settings.deal_stages, newStage)
        });
    };

    /** Blank clears to null; otherwise clamp to 0-100. */
    const updateStageProbability = (idx: number, raw: string) => {
        if (!settings) return;
        const n = raw.trim() === '' ? null : Number(raw);
        const probability = n === null || Number.isNaN(n) ? null : Math.min(100, Math.max(0, n));
        const newStages = settings.deal_stages.map((s, i) => (i === idx ? { ...s, probability } : s));
        setSettings({ ...settings, deal_stages: newStages });
    };

    const removeStage = (id: string) => {
        if (!settings) return;
        if (settings.deal_stages.length <= 1) {
            toast.error('Pipeline must have at least one stage.');
            return;
        }
        setSettings({
            ...settings,
            deal_stages: settings.deal_stages.filter(s => s.id !== id)
        });
    };

    const updateStageName = (idx: number, name: string) => {
        if (!settings) return;
        // `deal_stages[idx]` was mutated in place, so the pre-edit value was gone
        // by the time Escape could restore it. Replace the object instead.
        const newStages = settings.deal_stages.map((s, i) => (i === idx ? { ...s, name } : s));
        setSettings({ ...settings, deal_stages: newStages });
    };

    /**
     * Inline-edit keyboard contract for a pipeline stage name:
     *   Enter  → validate + leave edit mode (state stays local — no auto-save;
     *            persisting now happens only via the top "Save Configuration"
     *            button, same as Stage Type / Add Stage / Remove Stage)
     *   Escape → revert to the value the field held on focus, and leave edit mode
     * Blur follows the same validate-only contract as Enter.
     */
    const handleStageNameKeyDown = (
        e: React.KeyboardEvent<HTMLInputElement>,
        idx: number,
    ) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            // Drop the focus snapshot first so the blur handler below treats this
            // as already-committed and doesn't re-run validation a second time.
            const original = stageNameOnFocus.current[idx];
            delete stageNameOnFocus.current[idx];
            commitStageName(idx, original);
            e.currentTarget.blur();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            const original = stageNameOnFocus.current[idx];
            if (original !== undefined) updateStageName(idx, original);
            // Drop the snapshot so the blur that follows doesn't re-validate.
            delete stageNameOnFocus.current[idx];
            e.currentTarget.blur();
        }
    };

    /**
     * Shared commit logic for both Enter and blur: reject an empty/whitespace
     * name by reverting to the pre-edit value, otherwise leave the (already
     * locally-applied) edit in place for the user to persist via Save.
     */
    const commitStageName = (idx: number, original: string | undefined) => {
        const current = settings?.deal_stages[idx]?.name ?? '';
        if (!current.trim()) {
            if (original !== undefined) updateStageName(idx, original);
            toast.error('Stage name cannot be empty.');
        }
    };

    /** Validate on click-outside; no longer auto-saves. */
    const handleStageNameBlur = (idx: number) => {
        const original = stageNameOnFocus.current[idx];
        delete stageNameOnFocus.current[idx];
        if (original === undefined) return;
        commitStageName(idx, original);
    };

    const addSource = () => {
        if (!settings) return;
        const newSource = {
            id: `src-${Date.now()}`,
            name: 'New Source',
            archived: false
        };
        setSettings({
            ...settings,
            lead_sources: [...settings.lead_sources, newSource]
        });
    };

    const toggleArchiveSource = (id: string) => {
        if (!settings) return;
        setSettings({
            ...settings,
            lead_sources: settings.lead_sources.map(s =>
                s.id === id ? { ...s, archived: !s.archived } : s
            )
        });
    };

    const updateSourceName = (idx: number, name: string) => {
        if (!settings) return;
        const newSources = [...settings.lead_sources];
        newSources[idx].name = name;
        setSettings({ ...settings, lead_sources: newSources });
    };

    if (isLoading || !settings || !flagsLoaded) {
        return (
            <SettingsPageTemplate trail={[]} title="CRM Settings" description="Configure your workspace and custom data points" loading />
        );
    }

    return (
        <SettingsPageTemplate
            trail={[]}
            title="CRM Settings"
            description="Configure your workspace and custom data points"
            primaryAction={(canWriteSettings || (icpEnabled && onOpenIcps) || (estimatorEnabled && onOpenEstimator)) ? (
                <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-nb-2 max-md:justify-start">
                    {icpEnabled && onOpenIcps && (
                        <Button variant="secondary" onClick={onOpenIcps} data-testid="settings-open-icps" className="max-md:min-w-0 max-md:whitespace-normal">Ideal customers</Button>
                    )}
                    {estimatorEnabled && onOpenEstimator && (
                        <Button variant="secondary" onClick={onOpenEstimator} data-testid="settings-open-estimator" className="max-md:min-w-0 max-md:whitespace-normal">Estimator</Button>
                    )}
                    {canWriteSettings && (<>
                    {isDirty && !isSaving && (
                        <span className="flex items-center gap-1.5 text-xs font-bold text-warning">
                            <AlertCircle size={14} />
                            Unsaved changes
                        </span>
                    )}
                    {isDirty && !isSaving && (
                        <Button variant="secondary" onClick={() => { if (savedSnapshotRef.current) setSettings(JSON.parse(savedSnapshotRef.current)); }}>Cancel</Button>
                    )}
                    <Button onClick={handleSave} disabled={isSaving || !isDirty}><Save size={16} aria-hidden="true" />
                        {isSaving ? 'Saving…' : 'Save configuration'}
                    </Button>
                    </>)}
                </div>
            ) : undefined}
            sections={[
                { id: 'pipeline', label: 'Pipeline' },
                { id: 'lead-stages', label: 'Lead Stages' },
                { id: 'custom-fields', label: 'Custom Fields' },
                { id: 'sources', label: 'Lead Sources' },
                { id: 'scoring', label: 'Lead Scoring' },
                { id: 'deal-naming', label: 'Deal Naming' },
                ...(assignmentEnabled ? [{ id: 'assignment', label: 'Assignment' }] : []),
                ...(lossReasonsEnabled ? [{ id: 'loss-reasons', label: 'Loss reasons' }] : []),
                ...(leadRatingEnabled ? [{ id: 'lead-rating', label: 'Lead rating' }] : []),
                ...(duplicateRulesEnabled ? [{ id: 'duplicate-rules', label: 'Duplicate rules' }] : []),
                ...(quoteApprovalsEnabled ? [{ id: 'quote-approvals', label: 'Quote approvals' }] : []),
                ...(taskRemindersEnabled ? [{ id: 'task-reminders', label: 'Task reminders' }] : []),
                ...(salesSettingsEnabled ? [{ id: 'sales-commission', label: 'Sales & commission' }] : []),
            ]}
            activeSection={activeTab}
            onSectionChange={(id) => setActiveTab(id as SettingsTab)}
        >
            <div className="flex flex-col gap-nb-4">
                {activeTab === 'pipeline' && dealStagesFromFlow && (
                    <Card title="Deal Pipeline Stages" padding="none">
                        <Banner
                            variant="info"
                            data-testid="crm-deal-stages-flow-banner"
                            action={onOpenFlow ? { label: 'Open in Flow', onClick: onOpenFlow } : undefined}
                        >
                            Deal stages are managed in the Flow module. To add or change a stage, edit the CRM deal workflow in Flow.
                        </Banner>
                        <DataTable
                            name="crm-deal-stages-flow"
                            data-testid="crm-deal-stages-flow-table"
                            columns={[
                                { key: 'order', header: '#', widthClassName: 'w-12', render: (r: { idx: number }) => r.idx + 1 },
                                { key: 'name', header: 'Stage', render: (r: { stage: CRMSettings['deal_stages'][number] }) => r.stage.name },
                                {
                                    key: 'type',
                                    header: 'Type',
                                    render: (r: { stage: CRMSettings['deal_stages'][number] }) => (
                                        <Badge size="sm" tone={r.stage.type === 'WON' ? 'success' : r.stage.type === 'LOST' ? 'warning' : 'info'}>
                                            {r.stage.type === 'WON' ? 'Won' : r.stage.type === 'LOST' ? 'Lost' : 'Open'}
                                        </Badge>
                                    ),
                                },
                                {
                                    key: 'probability',
                                    header: 'Probability',
                                    align: 'right',
                                    render: (r: { stage: CRMSettings['deal_stages'][number] }) => (
                                        <span data-testid={`crm-deal-stage-prob-${r.stage.id}`}>
                                            {r.stage.probability == null ? 'Not set' : `${r.stage.probability}%`}
                                        </span>
                                    ),
                                },
                            ]}
                            rows={settings.deal_stages.map((stage, idx) => ({ stage, idx }))}
                            rowKey={(r) => r.stage.id}
                            getRowProps={(r) => ({ 'data-testid': `crm-deal-stage-row-${r.stage.id}` })}
                        />
                    </Card>
                )}

                {activeTab === 'pipeline' && !dealStagesFromFlow && (
                    <Card title="Deal Pipeline Stages" padding="none" actions={(
                        <Button variant="secondary" onClick={addStage}><Plus size={16} aria-hidden="true" /> Add stage</Button>
                    )}>
                        <p className="px-nb-4 pt-nb-3 text-xs text-fg-muted">The order defines your sales funnel</p>
                        <div className="p-6">
                            <div className="space-y-3">
                                {settings.deal_stages.map((stage, idx) => (
                                    <div key={stage.id} className="flex items-center gap-4 bg-surface-sunken border border-line p-3 rounded-nb group hover:border-line transition-all shadow-sm">
                                        <div className="w-8 h-8 rounded-lg bg-surface flex items-center justify-center text-xs font-semibold text-fg-muted">
                                            {idx + 1}
                                        </div>
                                        <div className="flex-1">
                                            <TextField
                                                name="settings-field-1"
                                                value={stage.name}
                                                onChange={(e) => updateStageName(idx, e.target.value)}
                                                onFocus={() => { stageNameOnFocus.current[idx] = stage.name; }}
                                                onKeyDown={(e) => handleStageNameKeyDown(e, idx)}
                                                onBlur={() => handleStageNameBlur(idx)}
                                                placeholder="Stage Name"
                                            />
                                        </div>
                                        <div className="w-28">
                                            <TextField
                                                name={`stage-probability-${stage.id}`}
                                                type="number"
                                                min={0}
                                                max={100}
                                                step={0.01}
                                                aria-label="Win probability (%)"
                                                placeholder="Prob. %"
                                                value={stage.probability ?? ''}
                                                onChange={(e) => updateStageProbability(idx, e.target.value)}
                                            />
                                        </div>
                                        <StageStatusSelect
                                            value={stage.type || 'OPEN'}
                                            onChange={(newType) => {
                                                const newStages = [...settings.deal_stages];
                                                newStages[idx].type = newType;
                                                setSettings({ ...settings, deal_stages: newStages });
                                            }}
                                        />
                                        <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <IconButton
                                                label="Remove Stage"
                                                variant="danger"
                                                icon={<Trash2 size={16} />}
                                                onClick={() => removeStage(stage.id)}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </Card>
                )}

                {activeTab === 'lead-stages' && (
                    <Card title="Lead Lifecycle Stages" padding="none">
                        <Banner
                            variant="info"
                            data-testid="crm-lead-stages-flow-banner"
                            action={onOpenFlow ? { label: 'Open in Flow', onClick: onOpenFlow } : undefined}
                        >
                            Lead stages are managed in the Flow module. To add or change a stage, edit the CRM lead workflow in Flow.
                        </Banner>
                        <div className="p-6">
                            <div className="space-y-3">
                                {settings.lead_stages.map((stage, idx) => (
                                    <div key={stage.id} className="flex items-center gap-4 bg-surface-sunken border border-line p-3 rounded-nb shadow-sm">
                                        <div className="w-8 h-8 rounded-lg bg-surface flex items-center justify-center text-xs font-semibold text-fg-muted">
                                            {idx + 1}
                                        </div>
                                        <div className="flex-1">
                                            <span className="text-sm font-bold text-fg">{stage.name}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </Card>
                )}

                {activeTab === 'custom-fields' && dlCustomFields && (
                    <Banner
                        variant="warning"
                        data-testid="crm-custom-fields-deprecated"
                        action={onOpenDataSettings ? { label: 'Open Data settings', onClick: onOpenDataSettings } : undefined}
                    >
                        Custom fields for leads and deals are now managed in Data settings (datasets crm.lead and crm.deal). This page is deprecated and no longer edits fields.
                    </Banner>
                )}

                {activeTab === 'custom-fields' && !dlCustomFields && (
                    <Grid gap="md">
                        {/* Lead Custom Fields */}
                        <GridItem span={{ lg: 4 }}><Card title="Lead Fields" padding="none" className="h-fit min-w-0" actions={(
                            <Button variant="secondary" onClick={() => {
                                        const newField = { id: `lcf-${Date.now()}`, label: 'New Field', type: 'text' as const, required: false };
                                        setSettings({ ...settings, lead_custom_fields: [...settings.lead_custom_fields, newField] });
                                    }}><Plus size={16} aria-hidden="true" /> Add</Button>
                        )}>
                            <div className="p-6">
                                <div className="space-y-3">
                                    {settings.lead_custom_fields.map((field, idx) => (
                                        <div key={field.id} className="bg-surface-sunken border border-line rounded-nb group hover:border-line transition-all">
                                            <div className="flex items-center gap-3 p-3">
                                                <div className="flex-1">
                                                    <TextField
                                                        name="settings-field-2"
                                                        value={field.label}
                                                        onChange={(e) => {
                                                            const newFields = [...settings.lead_custom_fields];
                                                            newFields[idx] = { ...newFields[idx], label: e.target.value };
                                                            setSettings({ ...settings, lead_custom_fields: newFields });
                                                        }}
                                                    />
                                                </div>
                                                <Select
                                                    name="settings-field-3"
                                                    value={field.type}
                                                    onChange={(e) => {
                                                        const newFields = [...settings.lead_custom_fields];
                                                        newFields[idx] = { ...newFields[idx], type: e.target.value as any, options: e.target.value === 'SELECT' ? (newFields[idx].options || []) : newFields[idx].options };
                                                        setSettings({ ...settings, lead_custom_fields: newFields });
                                                    }}
                                                    options={[{ value: 'text', label: 'TEXT' }, { value: 'number', label: 'NUM' }, { value: 'date', label: 'DATE' }, { value: 'boolean', label: 'BOOL' }, { value: 'SELECT', label: 'SELECT' }]}
                                                />
                                                <IconButton
                                                    label="Delete"
                                                    variant="danger"
                                                    icon={<Trash2 size={14} />}
                                                    onClick={() => {
                                                        setSettings({
                                                            ...settings,
                                                            lead_custom_fields: settings.lead_custom_fields.filter(f => f.id !== field.id)
                                                        });
                                                    }}
                                                />
                                            </div>
                                            {field.type === 'SELECT' && (
                                                <div className="px-3 pb-3 border-t border-line pt-2">
                                                    <div className="space-y-1.5">
                                                        {((field as any).options || []).map((opt: string, optIdx: number) => (
                                                            <div key={optIdx} className="flex items-center gap-2">
                                                                <TextField
                                                                    name="settings-field-4"
                                                                    value={opt}
                                                                    onChange={(e) => {
                                                                        const newFields = [...settings.lead_custom_fields];
                                                                        const newOpts = [...((newFields[idx] as any).options || [])];
                                                                        newOpts[optIdx] = e.target.value;
                                                                        newFields[idx] = { ...newFields[idx], options: newOpts } as any;
                                                                        setSettings({ ...settings, lead_custom_fields: newFields });
                                                                    }}
                                                                    placeholder={`Option ${optIdx + 1}`}
                                                                />
                                                                <IconButton
                                                                    label="Remove"
                                                                    variant="danger"
                                                                    icon={<X size={12} />}
                                                                    type="button"
                                                                    onClick={() => {
                                                                        const newFields = [...settings.lead_custom_fields];
                                                                        newFields[idx] = { ...newFields[idx], options: ((newFields[idx] as any).options || []).filter((_: any, i: number) => i !== optIdx) } as any;
                                                                        setSettings({ ...settings, lead_custom_fields: newFields });
                                                                    }}
                                                                />
                                                            </div>
                                                        ))}
                                                    </div>
                                                    <Button variant="secondary" type="button" onClick={() => {
                                                            const newFields = [...settings.lead_custom_fields];
                                                            newFields[idx] = { ...newFields[idx], options: [...((newFields[idx] as any).options || []), ''] } as any;
                                                            setSettings({ ...settings, lead_custom_fields: newFields });
                                                        }}><Plus size={10} /> Add Option</Button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </Card></GridItem>

                        {/* Deal Custom Fields */}
                        <GridItem span={{ lg: 4 }}><Card title="Deal Fields" padding="none" className="h-fit min-w-0" actions={(
                            <Button variant="secondary" onClick={() => {
                                        const newField = { id: `dcf-${Date.now()}`, label: 'New Field', type: 'text' as const, required: false };
                                        setSettings({ ...settings, deal_custom_fields: [...settings.deal_custom_fields, newField] });
                                    }}><Plus size={16} aria-hidden="true" /> Add</Button>
                        )}>
                            <div className="p-6">
                                <div className="space-y-3">
                                    {settings.deal_custom_fields.map((field, idx) => (
                                        <div key={field.id} className="bg-surface-sunken border border-line rounded-nb group hover:border-line transition-all">
                                            <div className="flex items-center gap-3 p-3">
                                                <div className="flex-1">
                                                    <TextField
                                                        name="settings-field-5"
                                                        value={field.label}
                                                        onChange={(e) => {
                                                            const newFields = [...settings.deal_custom_fields];
                                                            newFields[idx] = { ...newFields[idx], label: e.target.value };
                                                            setSettings({ ...settings, deal_custom_fields: newFields });
                                                        }}
                                                    />
                                                </div>
                                                <Select
                                                    name="settings-field-6"
                                                    value={field.type}
                                                    onChange={(e) => {
                                                        const newFields = [...settings.deal_custom_fields];
                                                        newFields[idx] = { ...newFields[idx], type: e.target.value as any, options: e.target.value === 'SELECT' ? ((newFields[idx] as any).options || []) : (newFields[idx] as any).options };
                                                        setSettings({ ...settings, deal_custom_fields: newFields });
                                                    }}
                                                    options={[{ value: 'text', label: 'TEXT' }, { value: 'number', label: 'NUM' }, { value: 'date', label: 'DATE' }, { value: 'boolean', label: 'BOOL' }, { value: 'SELECT', label: 'SELECT' }]}
                                                />
                                                <IconButton
                                                    label="Delete"
                                                    variant="danger"
                                                    icon={<Trash2 size={14} />}
                                                    onClick={() => {
                                                        setSettings({
                                                            ...settings,
                                                            deal_custom_fields: settings.deal_custom_fields.filter(f => f.id !== field.id)
                                                        });
                                                    }}
                                                />
                                            </div>
                                            {field.type === 'SELECT' && (
                                                <div className="px-3 pb-3 border-t border-line pt-2">
                                                    <div className="space-y-1.5">
                                                        {((field as any).options || []).map((opt: string, optIdx: number) => (
                                                            <div key={optIdx} className="flex items-center gap-2">
                                                                <TextField
                                                                    name="settings-field-7"
                                                                    value={opt}
                                                                    onChange={(e) => {
                                                                        const newFields = [...settings.deal_custom_fields];
                                                                        const newOpts = [...((newFields[idx] as any).options || [])];
                                                                        newOpts[optIdx] = e.target.value;
                                                                        newFields[idx] = { ...newFields[idx], options: newOpts } as any;
                                                                        setSettings({ ...settings, deal_custom_fields: newFields });
                                                                    }}
                                                                    placeholder={`Option ${optIdx + 1}`}
                                                                />
                                                                <IconButton
                                                                    label="Remove"
                                                                    variant="danger"
                                                                    icon={<X size={12} />}
                                                                    type="button"
                                                                    onClick={() => {
                                                                        const newFields = [...settings.deal_custom_fields];
                                                                        newFields[idx] = { ...newFields[idx], options: ((newFields[idx] as any).options || []).filter((_: any, i: number) => i !== optIdx) } as any;
                                                                        setSettings({ ...settings, deal_custom_fields: newFields });
                                                                    }}
                                                                />
                                                            </div>
                                                        ))}
                                                    </div>
                                                    <Button variant="secondary" type="button" onClick={() => {
                                                            const newFields = [...settings.deal_custom_fields];
                                                            newFields[idx] = { ...newFields[idx], options: [...((newFields[idx] as any).options || []), ''] } as any;
                                                            setSettings({ ...settings, deal_custom_fields: newFields });
                                                        }}><Plus size={10} /> Add Option</Button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </Card></GridItem>

                        {/* Partner Custom Fields */}
                        <GridItem span={{ lg: 4 }}><Card title="Partner Fields" padding="none" className="h-fit min-w-0" actions={(
                            <Button variant="secondary" onClick={() => {
                                        const newField = { id: `pcf-${Date.now()}`, label: 'New Field', type: 'text' as const, required: false };
                                        setSettings({ ...settings, partner_custom_fields: [...(settings.partner_custom_fields || []), newField] });
                                    }}><Plus size={16} aria-hidden="true" /> Add</Button>
                        )}>
                            <div className="p-6">
                                <div className="space-y-3">
                                    {(settings.partner_custom_fields || []).map((field, idx) => (
                                        <div key={field.id} className="bg-surface-sunken border border-line rounded-nb group hover:border-line transition-all">
                                            <div className="flex items-center gap-3 p-3">
                                                <div className="flex-1">
                                                    <TextField
                                                        name="settings-field-8"
                                                        value={field.label}
                                                        onChange={(e) => {
                                                            const newFields = [...(settings.partner_custom_fields || [])];
                                                            newFields[idx] = { ...newFields[idx], label: e.target.value };
                                                            setSettings({ ...settings, partner_custom_fields: newFields });
                                                        }}
                                                    />
                                                </div>
                                                <Select
                                                    name="settings-field-9"
                                                    value={field.type}
                                                    onChange={(e) => {
                                                        const newFields = [...(settings.partner_custom_fields || [])];
                                                        newFields[idx] = { ...newFields[idx], type: e.target.value as any, options: e.target.value === 'SELECT' ? (newFields[idx].options || []) : newFields[idx].options };
                                                        setSettings({ ...settings, partner_custom_fields: newFields });
                                                    }}
                                                    options={[{ value: 'text', label: 'TEXT' }, { value: 'number', label: 'NUM' }, { value: 'date', label: 'DATE' }, { value: 'boolean', label: 'BOOL' }, { value: 'SELECT', label: 'SELECT' }]}
                                                />
                                                <IconButton
                                                    label="Delete"
                                                    variant="danger"
                                                    icon={<Trash2 size={14} />}
                                                    onClick={() => {
                                                        setSettings({
                                                            ...settings,
                                                            partner_custom_fields: (settings.partner_custom_fields || []).filter(f => f.id !== field.id)
                                                        });
                                                    }}
                                                />
                                            </div>
                                            {field.type === 'SELECT' && (
                                                <div className="px-3 pb-3 border-t border-line pt-2">
                                                    <div className="space-y-1.5">
                                                        {(field.options || []).map((opt: string, optIdx: number) => (
                                                            <div key={optIdx} className="flex items-center gap-2">
                                                                <TextField
                                                                    name="settings-field-10"
                                                                    value={opt}
                                                                    onChange={(e) => {
                                                                        const newFields = [...(settings.partner_custom_fields || [])];
                                                                        const newOpts = [...(newFields[idx].options || [])];
                                                                        newOpts[optIdx] = e.target.value;
                                                                        newFields[idx] = { ...newFields[idx], options: newOpts };
                                                                        setSettings({ ...settings, partner_custom_fields: newFields });
                                                                    }}
                                                                    placeholder={`Option ${optIdx + 1}`}
                                                                />
                                                                <IconButton
                                                                    label="Remove"
                                                                    variant="danger"
                                                                    icon={<X size={12} />}
                                                                    type="button"
                                                                    onClick={() => {
                                                                        const newFields = [...(settings.partner_custom_fields || [])];
                                                                        newFields[idx] = { ...newFields[idx], options: (newFields[idx].options || []).filter((_: any, i: number) => i !== optIdx) };
                                                                        setSettings({ ...settings, partner_custom_fields: newFields });
                                                                    }}
                                                                />
                                                            </div>
                                                        ))}
                                                    </div>
                                                    <Button variant="secondary" type="button" onClick={() => {
                                                            const newFields = [...(settings.partner_custom_fields || [])];
                                                            newFields[idx] = { ...newFields[idx], options: [...(newFields[idx].options || []), ''] };
                                                            setSettings({ ...settings, partner_custom_fields: newFields });
                                                        }}><Plus size={10} /> Add Option</Button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                    {(settings.partner_custom_fields || []).length === 0 && (
                                        <p className="text-xs text-fg-muted font-bold text-center py-4">No partner fields yet. Click Add to create one.</p>
                                    )}
                                </div>
                            </div>
                        </Card></GridItem>
                    </Grid>
                )}

                {activeTab === 'sources' && (
                    <Card title="Lead Source Types" padding="none">
                        <p className="px-nb-4 pt-nb-3 text-xs text-fg-muted">Where do your leads come from? system types cannot be deleted.</p>
                        <div className="p-6 space-y-4">
                            <div className="space-y-2">
                                {sourceTypes.map(option => (
                                    <div key={option.id} className={`flex items-center gap-4 border p-3 rounded-nb transition-all ${!option.is_active ? 'opacity-50 border-line bg-surface-sunken' : 'border-line bg-surface-sunken hover:border-line'}`}>
                                        <div className="flex-1">
                                            <span className="text-sm font-bold text-fg">{option.label}</span>
                                            <span className="ml-2 text-xs font-semibold text-fg-muted">{option.value}</span>
                                        </div>
                                        {option.is_system && (
                                            <Badge tone="primary" size="sm" shape="pill">System</Badge>
                                        )}
                                        {canWriteSettings && (
                                            <div className="flex items-center gap-2">
                                                <IconButton
                                                    label={option.is_active ? 'Deactivate' : 'Activate'}
                                                    variant="ghost"
                                                    icon={option.is_active ? <ToggleRight size={18} className="text-success" /> : <ToggleLeft size={18} />}
                                                    onClick={() => handleToggleSourceActive(option)}
                                                />
                                                {!option.is_system && (
                                                    <IconButton
                                                        label="Delete"
                                                        variant="danger"
                                                        icon={<Trash2 size={16} />}
                                                        onClick={() => handleDeleteSourceType(option.id)}
                                                    />
                                                )}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                            {canWriteSettings && (
                                <div className="flex items-center gap-3 pt-2 border-t border-line">
                                    <TextField
                                        name="settings-field-11"
                                        value={newSourceLabel}
                                        onChange={(e) => setNewSourceLabel(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleAddSourceType()}
                                        placeholder="New source type label…"
                                    />
                                    <Button variant="secondary" onClick={handleAddSourceType} disabled={isAddingSource || !newSourceLabel.trim()}><Plus size={16} aria-hidden="true" /> Add</Button>
                                </div>
                            )}
                        </div>
                    </Card>
                )}
                {activeTab === 'scoring' && (
                    <div className="flex flex-col gap-nb-4">
                        {leadTemperatureEnabled && <LeadTemperatureSettingsCard canWrite={canWriteSettings} />}
                        {/* ── Rules Section ── */}
                        <Card title="Lead Scoring Rules" padding="none" actions={(
                            <div className="flex items-center gap-2">
                                    <Button variant="secondary" onClick={handleRecalculateScores} disabled={isRecalculating}>{isRecalculating ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} /> } Recalculate scores</Button>
                                    {!isAddingRule && (
                                        <Button variant="secondary" onClick={handleStartAddRule}><Plus size={12} /> Add rule</Button>
                                    )}
                                </div>
                        )}>
                            <p className="px-nb-4 pt-nb-3 text-xs text-fg-muted">Rule-based auto-scoring engine</p>
                            <div className="p-6 space-y-3">
                                {/* Add-rule form */}
                                {isAddingRule && (
                                    <ScoringRuleForm
                                        draft={draftRule}
                                        onChange={setDraftRule}
                                        onSave={handleSaveNewRule}
                                        onCancel={handleCancelRuleEdit}
                                        isSaving={isSavingRule}
                                        sourceTypes={sourceTypes}
                                        customFields={settings?.lead_custom_fields ?? []}
                                        getFieldType={getFieldType}
                                    />
                                )}

                                {scoringRules.length === 0 && !isAddingRule && (
                                    <p className="text-center text-xs text-fg-muted font-bold py-8">
                                        No scoring rules yet. Click Add rule to get started.
                                    </p>
                                )}

                                {scoringRules.map((rule, idx) => (
                                    editingRuleId === rule.id ? (
                                        <ScoringRuleForm
                                            key={rule.id}
                                            draft={draftRule}
                                            onChange={setDraftRule}
                                            onSave={handleSaveRuleEdit}
                                            onCancel={handleCancelRuleEdit}
                                            isSaving={isSavingRule}
                                            sourceTypes={sourceTypes}
                                            customFields={settings?.lead_custom_fields ?? []}
                                            getFieldType={getFieldType}
                                        />
                                    ) : (
                                        <div key={rule.id} className="flex items-center gap-3 bg-surface-sunken border border-line p-4 rounded-nb group hover:border-line transition-all">
                                            {/* Priority */}
                                            <span className="text-xs font-semibold text-fg-muted w-4 text-center">{idx + 1}</span>

                                            {/* Icon */}
                                            <div className="w-8 h-8 rounded-lg bg-surface flex items-center justify-center text-warning shrink-0">
                                                <Zap size={14} />
                                            </div>

                                            {/* Content */}
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 mb-0.5">
                                                    <span className="text-sm font-bold text-fg truncate">{rule.name}</span>
                                                    <Badge size="sm" tone={rule.rule_type === 'source' ? 'primary' : rule.rule_type === 'activity' ? 'info' : 'warning'}>
                                                        {rule.rule_type === 'source' ? 'Source' : rule.rule_type === 'activity' ? 'Activity' : 'Field'}
                                                    </Badge>
                                                </div>
                                                <p className="text-xs text-fg-muted font-bold truncate">
                                                    {getTargetLabel(rule)} — {getRuleConditionLabel(rule)}
                                                </p>
                                            </div>

                                            {/* Score badge */}
                                            <div className={`text-sm font-semibold px-2 py-1 rounded-lg shrink-0 ${rule.score_points >= 0 ? 'text-success bg-success/10' : 'text-danger bg-danger/10'}`}>
                                                {rule.score_points >= 0 ? '+' : ''}{rule.score_points}
                                            </div>

                                            {/* Active toggle */}
                                            <IconButton
                                                label={rule.is_active ? 'Deactivate' : 'Activate'}
                                                variant="ghost"
                                                icon={rule.is_active ? <ToggleRight size={22} className="text-success" /> : <ToggleLeft size={22} className="text-fg-muted" />}
                                                onClick={() => handleToggleRuleActive(rule)}
                                            />

                                            {/* Edit / Delete */}
                                            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                                <IconButton
                                                    label="Edit"
                                                    variant="ghost"
                                                    icon={<Edit2 size={14} />}
                                                    onClick={() => handleStartEditRule(rule)}
                                                />
                                                <IconButton
                                                    label="Delete"
                                                    variant="danger"
                                                    icon={<Trash2 size={14} />}
                                                    onClick={() => handleDeleteRule(rule.id)}
                                                />
                                            </div>
                                        </div>
                                    )
                                ))}
                            </div>
                        </Card>

                        {/* ── Score Bands Section ── */}
                        <Card title="Score Bands" padding="none">
                            <p className="px-nb-4 pt-nb-3 text-xs text-fg-muted">Define what each score range means</p>
                            <div className="p-6 space-y-2">
                                {scoreCategories.map(cat => (
                                    <div key={cat.id} className="flex items-center gap-4 bg-surface-sunken border border-line p-3 rounded-nb">
                                        <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                                        <div className="flex-1 flex items-center gap-3">
                                            <TextField
                                                name="settings-field-12"
                                                value={cat.label}
                                                onChange={e => setScoreCategories(prev => prev.map(c => c.id === cat.id ? { ...c, label: e.target.value } : c))}
                                                onBlur={e => handleUpdateCategory(cat, { label: e.target.value })}
                                            />
                                            <div className="flex items-center gap-1 text-xs font-semibold text-fg-muted">
                                                <TextField
                                                    name="settings-field-13"
                                                    type="number"
                                                    value={cat.min_score}
                                                    onChange={e => setScoreCategories(prev => prev.map(c => c.id === cat.id ? { ...c, min_score: parseInt(e.target.value) || 0 } : c))}
                                                    onBlur={e => handleUpdateCategory(cat, { min_score: parseInt(e.target.value) || 0 })}
                                                />
                                                <span>→</span>
                                                {cat.max_score !== null ? (
                                                    <TextField
                                                        name="settings-field-14"
                                                        type="number"
                                                        value={cat.max_score ?? ''}
                                                        onChange={e => setScoreCategories(prev => prev.map(c => c.id === cat.id ? { ...c, max_score: parseInt(e.target.value) || 0 } : c))}
                                                        onBlur={e => handleUpdateCategory(cat, { max_score: parseInt(e.target.value) || 0 })}
                                                    />
                                                ) : (
                                                    <span className="text-fg-muted italic">∞</span>
                                                )}
                                            </div>
                                        </div>
                                        <ColorPicker
                                            name={`score-category-color-${cat.id}`}
                                            aria-label="Pick color"
                                            value={cat.color}
                                            onChange={(color) => {
                                                setScoreCategories(prev => prev.map(c => c.id === cat.id ? { ...c, color } : c));
                                                handleUpdateCategory(cat, { color });
                                            }}
                                        />
                                    </div>
                                ))}
                            </div>
                        </Card>
                    </div>
                )}

                {activeTab === 'deal-naming' && (
                    <DealNamingSettingsTab
                        initialConfig={settings?.deal_naming ?? null}
                        canWrite={canWriteSettings}
                        onChange={(cfg) => setSettings(s => s ? { ...s, deal_naming: cfg } : s)}
                    />
                )}

                {activeTab === 'assignment' && assignmentEnabled && (
                    <AssignmentRulesSettingsTab canWrite={canWriteSettings} />
                )}
                {activeTab === 'loss-reasons' && lossReasonsEnabled && <LossReasonsSettingsTab canWrite={canWriteSettings} />}
                {activeTab === 'lead-rating' && leadRatingEnabled && <LeadRatingSettingsTab canWrite={canWriteSettings} />}
                {activeTab === 'duplicate-rules' && duplicateRulesEnabled && <DuplicateRulesSettingsTab canWrite={canWriteSettings} />}
                {activeTab === 'quote-approvals' && quoteApprovalsEnabled && <QuoteApprovalSettingsTab canWrite={canWriteSettings} />}
                {activeTab === 'task-reminders' && taskRemindersEnabled && <TaskReminderSettingsTab canWrite={canWriteSettings} />}
                {activeTab === 'sales-commission' && salesSettingsEnabled && (
                    <SalesCommissionSettingsTab canWrite={canWriteSettings} />
                )}
            </div>
        </SettingsPageTemplate>
    );
};

// ─── Scoring Rule Form (inline) ───────────────────────────────────────────────

interface ScoringRuleFormProps {
    draft: Partial<LeadScoringRule>;
    onChange: (d: Partial<LeadScoringRule>) => void;
    onSave: () => void;
    onCancel: () => void;
    isSaving: boolean;
    sourceTypes: SourceTypeOption[];
    customFields: import('../types/crm').CustomFieldDefinition[];
    getFieldType: (ruleType: string, targetField: string) => string;
}

function ScoringRuleForm({
    draft, onChange, onSave, onCancel, isSaving, sourceTypes, customFields, getFieldType,
}: ScoringRuleFormProps) {
    const ruleType = draft.rule_type || 'source';
    const targetField = draft.target_field || '';
    const fieldType = getFieldType(ruleType, targetField);
    const conditions = getConditions(ruleType, fieldType);
    // Source rules compare against the selected Source option itself — no separate value needed
    const hideValue = ['is_empty', 'is_not_empty'].includes(draft.condition || '') || ruleType === 'source';

    const inputCls = 'w-full bg-surface-sunken border border-line text-fg text-xs font-bold rounded-lg px-3 py-2 outline-none focus:border-warning transition-colors';
    const labelCls = 'text-xs font-semibold text-fg-muted mb-1 block';

    const getTargetOptions = () => {
        if (ruleType === 'source') return sourceTypes.map(s => ({ value: s.value, label: s.label }));
        if (ruleType === 'activity') return SCOREABLE_ACTIVITY_TYPES;
        const standard = STANDARD_LEAD_FIELDS.map(f => ({ value: f.value, label: f.label }));
        const custom = customFields.map(f => ({ value: f.id, label: `${f.label} (custom)` }));
        return [...standard, ...custom];
    };

    return (
        <div className="bg-bg border border-warning/30 rounded-nb p-5 space-y-4">
            {/* Row 1: Name */}
            <div>
                <label className={labelCls}>Rule Name</label>
                <TextField
                    name="settings-field-15"
                    value={draft.name || ''}
                    onChange={e => onChange({ ...draft, name: e.target.value })}
                    placeholder="e.g. High Budget Lead"
                    autoFocus
                />
            </div>

            {/* Row 2: Type + Target + Condition + Value */}
            <Grid gap="md">
                <GridItem span={3}><div>
                    <label className={labelCls}>Rule Type</label>
                    <Select
                        name="settings-field-16"
                        value={ruleType}
                        onChange={e => onChange({ ...draft, rule_type: e.target.value as any, target_field: '', condition: 'equals', value: '' })}
                        options={[{ value: 'source', label: 'Source' }, { value: 'activity', label: 'Activity' }, { value: 'field', label: 'Data Field' }]}
                    />
                </div></GridItem>

                <GridItem span={3}><div>
                    <label className={labelCls}>{ruleType === 'source' ? 'Source' : ruleType === 'activity' ? 'Activity' : 'Field'}</label>
                    <Select
                        name="settings-field-17"
                        value={targetField}
                        onChange={e => onChange({ ...draft, target_field: e.target.value, condition: conditions[0]?.value as any || 'equals', value: '' })}
                        options={[{ value: '', label: 'Select…' }, ...getTargetOptions().map(o => ({ value: o.value, label: o.label }))]}
                    />
                </div></GridItem>

                <GridItem span={3}><div>
                    <label className={labelCls}>Condition</label>
                    <Select
                        name="settings-field-18"
                        value={draft.condition || 'equals'}
                        onChange={e => onChange({ ...draft, condition: e.target.value as any })}
                        options={[...conditions.map(c => ({ value: c.value, label: c.label }))]}
                    />
                </div></GridItem>

                {!hideValue && (
                    <GridItem span={3}><div>
                        <label className={labelCls}>Value</label>
                        <TextField
                            name="settings-field-19"
                            type={fieldType === 'number' || fieldType === 'NUMBER' ? 'number' : 'text'}
                            value={draft.value || ''}
                            onChange={e => onChange({ ...draft, value: e.target.value })}
                            placeholder="Compare value"
                        />
                    </div></GridItem>
                )}
            </Grid>

            {/* Row 3: Points + Active + Actions */}
            <div className="flex flex-wrap items-end gap-4">
                <div className="w-32">
                    <label className={labelCls}>Score Points</label>
                    <TextField
                        name="settings-field-20"
                        type="number"
                        value={draft.score_points ?? 10}
                        onChange={e => onChange({ ...draft, score_points: parseInt(e.target.value) || 0 })}
                    />
                </div>

                <div className="flex items-center gap-2 pb-2">
                    <label className={`${labelCls} mb-0`}>Active</label>
                    <IconButton
                        label="Toggle"
                        variant="ghost"
                        icon={draft.is_active !== false ? <ToggleRight size={22} className="text-success" /> : <ToggleLeft size={22} className="text-fg-muted" />}
                        type="button"
                        onClick={() => onChange({ ...draft, is_active: !draft.is_active })}
                    />
                </div>

                <div className="flex gap-2 ml-auto">
                    <IconButton
                        label="Remove"
                        variant="ghost"
                        icon={<X size={12} />}
                        onClick={onCancel}
                    />
                    <Button variant="secondary" onClick={onSave} disabled={isSaving}>{isSaving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Save rule</Button>
                </div>
            </div>
        </div>
    );
};

export default SettingsPage;
