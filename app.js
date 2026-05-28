'use strict';

class Cipher {
    static #KEY = 'AppleElite_v2_';
    static encrypt(p) {
        try {
            const k = Cipher.#KEY;
            const x = Array.from(p).map((c, i) => String.fromCharCode(c.charCodeAt(0) ^ k.charCodeAt(i % k.length))).join('');
            return btoa(unescape(encodeURIComponent(x)));
        } catch { return btoa(p); }
    }
    static decrypt(c) {
        try {
            const k = Cipher.#KEY;
            const x = decodeURIComponent(escape(atob(c)));
            return Array.from(x).map((ch, i) => String.fromCharCode(ch.charCodeAt(0) ^ k.charCodeAt(i % k.length))).join('');
        } catch { return c; }
    }
}

class Storage {
    static #KEY = 'ace_tasks_v4';
    static save(t) { localStorage.setItem(Storage.#KEY, Cipher.encrypt(JSON.stringify(t))); }
    static load() {
        const r = localStorage.getItem(Storage.#KEY);
        if (!r) return [];
        try { return JSON.parse(Cipher.decrypt(r)) || []; } catch { return []; }
    }
}

class State {
    #tasks = [];
    constructor() { 
        this.#tasks = Storage.load(); 
        this.migrate();
    }
    
    migrate() {
        const today = new Date().toLocaleDateString('en-CA');
        let changed = false;
        this.#tasks.forEach(t => {
            if (t.risk) { t.priority = t.risk; delete t.risk; changed = true; }
            if (!t.date && t.type !== 'habit') { t.date = today; changed = true; }
            if (!t.status) { t.status = t.done ? 'done' : 'todo'; changed = true; }
            if (!t.priority) { t.priority = 'none'; changed = true; }
            if (!t.category) { t.category = 'none'; changed = true; }
        });
        if (changed) this.save();
    }

    get all() { return this.#tasks; }
    
    get progress() {
        if (!this.#tasks.length) return 0;
        return Math.round((this.#tasks.filter(t => t.status === 'done').length / this.#tasks.length) * 100);
    }

    get dailyProgress() {
        const today = new Date().toLocaleDateString('en-CA');
        const todayTasks = this.#tasks.filter(t => t.date === today && t.type !== 'habit');
        if (!todayTasks.length) return 0;
        return Math.round((todayTasks.filter(t => t.status === 'done').length / todayTasks.length) * 100);
    }

    add(f) {
        const today = new Date().toLocaleDateString('en-CA');
        const t = { id: crypto.randomUUID(), createdAt: Date.now(), date: f.date === undefined ? today : f.date, status: f.status || 'todo', type: 'task', ...f };
        t.done = (t.status === 'done');
        this.#tasks.unshift(t);
        this.save();
    }
    toggle(id) { 
        const t = this.#tasks.find(x => x.id === id); 
        if (t) { 
            t.status = (t.status === 'done') ? 'todo' : 'done';
            t.done = (t.status === 'done'); 
        } 
        this.save(); 
    }
    remove(id) { this.#tasks = this.#tasks.filter(x => x.id !== id); this.save(); }
    update(id, f) {
        const t = this.#tasks.find(x => x.id === id);
        if (t) { Object.assign(t, f); t.done = (t.status === 'done'); this.save(); }
    }
    duplicate(id) {
        const t = this.#tasks.find(x => x.id === id);
        if (t) {
            const clone = JSON.parse(JSON.stringify(t));
            clone.id = crypto.randomUUID();
            clone.createdAt = Date.now();
            clone.title = `Copy of ${clone.title}`;
            this.#tasks.unshift(clone);
            this.save();
            return true;
        }
        return false;
    }
    save() { Storage.save(this.#tasks); }
}

class NLP {
    static parse(v) {
        let t = v.trim();
        let priority = null, tags = [];
        const pM = t.match(/!(high|medium|low)/i); if (pM) { priority = pM[1].toLowerCase(); t = t.replace(pM[0], ''); }
        const tM = t.match(/#(\w+)/g); if (tM) { tags = tM.map(x => x.substring(1)); tM.forEach(x => t = t.replace(x, '')); }
        return { title: t.trim(), priority, tags };
    }
}

class Renderer {
    static card(t, isFocus = false) {
        const li = document.createElement('li');
        li.className = `task-card ${t.status === 'done' ? 'is-done' : ''} ${isFocus ? 'focus-target' : ''}`;
        li.dataset.id = t.id;

        let deadlineHtml = '';
        if (t.deadline) {
            const d = new Date(t.deadline);
            deadlineHtml = `<div class="task-deadline-pill">⏰ ${d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>`;
        }

        li.innerHTML = `
            <div class="checkbox" data-action="toggle" data-id="${t.id}"></div>
            <div class="task-info">
                <div class="task-title">${t.title}</div>
                ${t.desc ? `<div class="task-desc">${t.desc}</div>` : ''}
                ${deadlineHtml}
                <div class="task-meta">
                    ${t.priority && t.priority !== 'none' ? `<span class="meta-pill pill-priority-${t.priority}">${t.priority}</span>` : ''}
                    ${t.category && t.category !== 'none' ? `<span class="meta-pill pill-type-${t.category}">${t.category}</span>` : ''}
                    ${t.tags && t.tags.length ? t.tags.map(x => `<span class="meta-pill pill-tag">#${x}</span>`).join('') : ''}
                </div>
            </div>
            <div class="task-actions">
                <button class="edit-btn" data-action="duplicate" data-id="${t.id}" title="Duplicate">⧉</button>
                <button class="edit-btn" data-action="edit" data-id="${t.id}" title="Edit">✎</button>
                <button class="delete-btn" data-action="delete" data-id="${t.id}">×</button>
            </div>
        `;
        return li;
    }
}

class ThemeManager {
    static init() {
        const saved = localStorage.getItem('ace_theme') || 'light';
        document.body.setAttribute('data-theme', saved);
        this.updateIcon(saved);
    }
    static toggle() {
        const current = document.body.getAttribute('data-theme');
        const next = current === 'dark' ? 'light' : 'dark';
        document.body.setAttribute('data-theme', next);
        localStorage.setItem('ace_theme', next);
        this.updateIcon(next);
    }
    static updateIcon(t) {
        const icon = document.querySelector('.theme-icon');
        if (icon) icon.innerText = t === 'dark' ? '☀️' : '🌙';
    }
}

class AgendaManager {
    constructor(onSelect, getTasksByDate) {
        this.onSelect = onSelect;
        this.getTasksByDate = getTasksByDate;
        this.selectedDate = new Date().toLocaleDateString('en-CA');
        this.el = {
            list: document.getElementById('agenda-list'),
            month: document.getElementById('agenda-month')
        };
        this.render();
    }

    render() {
        this.el.list.innerHTML = '';
        const now = new Date();
        this.el.month.innerText = now.toLocaleString([], { month: 'long', year: 'numeric' });

        for (let i = 0; i < 14; i++) {
            const d = new Date();
            d.setDate(now.getDate() + i);
            const dateStr = d.toLocaleDateString('en-CA');
            const tasks = this.getTasksByDate(dateStr);

            const item = document.createElement('div');
            item.className = `agenda-item ${dateStr === this.selectedDate ? 'selected' : ''}`;
            
            const dayName = d.toLocaleString([], { weekday: 'short' });
            const dayNum = d.getDate();

            item.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                    <div>
                        <div class="agenda-day">${dayName}</div>
                        <div class="agenda-date">${dayNum} ${d.toLocaleString([], { month: 'short' })}</div>
                    </div>
                    <div class="agenda-count">${tasks.length} tasks</div>
                </div>
            `;

            item.onclick = () => {
                this.selectedDate = dateStr;
                this.render();
                this.onSelect(dateStr);
            };
            this.el.list.appendChild(item);
        }
    }
}

class App {
    constructor() {
        this.state = new State();
        this.query = '';
        this.focusMode = false;
        this.editingId = null;
        this.currentView = 'all';
        this.selectedDate = new Date().toLocaleDateString('en-CA');
        this.sortBy = 'newest';
        this.filterType = 'all';
        this.currentDeadline = null;
        this.init();
    }

    init() {
        this.bindDOM();
        this.bindEvents();
        ThemeManager.init();
        this.agenda = new AgendaManager(
            (date) => { this.selectedDate = date; this.render(); },
            (date) => this.state.all.filter(t => t.date === date && t.type !== 'habit')
        );
        this.startClock();
        this.render();
    }

    bindDOM() {
        this.el = {
            input: document.getElementById('task-input'),
            desc: document.getElementById('desc-input'),
            descContainer: document.getElementById('desc-container'),
            priority: document.getElementById('priority-select'),
            type: document.getElementById('type-select'),
            addBtn: document.getElementById('add-task-btn'),
            search: document.getElementById('search-input'),
            sort: document.getElementById('sort-select'),
            filterType: document.getElementById('filter-type-select'),
            list: document.getElementById('task-list'),
            count: document.getElementById('task-count'),
            progress: document.getElementById('progress-fill'),
            progText: document.getElementById('progress-text'),
            dailyProgress: document.getElementById('daily-progress-fill'),
            dailyProgText: document.getElementById('daily-progress-text'),
            focusBanner: document.getElementById('focus-banner'),
            focusName: document.getElementById('focus-task-name'),
            theme: document.getElementById('theme-toggle'),
            kanban: document.getElementById('kanban-board'),
            toasts: document.getElementById('toast-container'),
            modal: document.getElementById('deadline-modal'),
            modalInput: document.getElementById('deadline-input'),
            openDeadline: document.getElementById('open-deadline-btn'),
            closeModal: document.getElementById('close-modal'),
            saveDeadline: document.getElementById('save-deadline'),
            clearDeadline: document.getElementById('clear-deadline'),
            toggleDesc: document.getElementById('toggle-desc-btn')
        };
    }

    showToast(message, icon = '✅') {
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
        this.el.toasts.appendChild(toast);
        setTimeout(() => toast.remove(), 3500);
    }

    bindEvents() {
        const setView = (view) => {
            this.currentView = view;
            document.querySelectorAll('.nav-item').forEach(btn => btn.classList.toggle('active', btn.dataset.view === view));
            this.render();
        };

        document.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', e => setView(e.currentTarget.dataset.view)));

        this.el.toggleDesc.onclick = () => {
            this.el.descContainer.classList.toggle('hidden');
            if (!this.el.descContainer.classList.contains('hidden')) this.el.desc.focus();
        };

        this.el.openDeadline.onclick = () => this.el.modal.classList.remove('hidden');
        this.el.closeModal.onclick = () => this.el.modal.classList.add('hidden');
        this.el.clearDeadline.onclick = () => {
            this.currentDeadline = null; this.el.modalInput.value = '';
            this.el.modal.classList.add('hidden'); this.showToast('Deadline Cleared', '🧹');
        };
        this.el.saveDeadline.onclick = () => {
            if (this.el.modalInput.value) {
                this.currentDeadline = this.el.modalInput.value;
                this.el.modal.classList.add('hidden'); this.showToast('Deadline Set', '⏰');
            }
        };

        const handleSubmit = () => {
            const title = this.el.input.value.trim();
            const desc = this.el.desc.value.trim();
            const priority = this.el.priority.value;
            const category = this.el.type.value;

            if (title) {
                const parsed = NLP.parse(title);
                parsed.desc = desc;
                parsed.priority = parsed.priority || priority;
                parsed.category = category;
                parsed.deadline = this.currentDeadline;

                if (this.editingId) {
                    this.state.update(this.editingId, parsed);
                    this.editingId = null;
                    this.el.addBtn.innerText = 'Add Task';
                    this.showToast('Task Updated', '📝');
                } else {
                    parsed.date = this.selectedDate;
                    if (this.currentView === 'habits') parsed.type = 'habit';
                    this.state.add(parsed);
                    this.showToast('Task Added', '✨');
                }
                
                this.el.input.value = ''; this.el.desc.value = '';
                this.el.priority.value = 'none'; this.el.type.value = 'none';
                this.el.descContainer.classList.add('hidden');
                this.currentDeadline = null; this.el.modalInput.value = '';
                
                this.agenda.render();
                this.render();
            }
        };

        this.el.addBtn.addEventListener('click', handleSubmit);
        this.el.input.addEventListener('keydown', e => { if (e.key === 'Enter' && e.ctrlKey) handleSubmit(); });
        this.el.search.addEventListener('input', (e) => { this.query = e.target.value.toLowerCase(); this.render(); });
        this.el.sort.addEventListener('change', (e) => { this.sortBy = e.target.value; this.render(); });
        this.el.filterType.addEventListener('change', (e) => { this.filterType = e.target.value; this.render(); });
        
        const handleActions = e => {
            const btn = e.target.closest('[data-action]');
            if (!btn) return;
            const { action, id } = btn.dataset;
            if (action === 'toggle') { this.state.toggle(id); this.render(); this.agenda.render(); }
            if (action === 'delete') { this.state.remove(id); this.agenda.render(); this.render(); this.showToast('Task Removed', '🗑️'); }
            if (action === 'edit') { this.startEdit(id); }
            if (action === 'duplicate') { if (this.state.duplicate(id)) { this.agenda.render(); this.render(); this.showToast('Task Duplicated', '⧉'); } }
        };
        
        this.el.list.addEventListener('click', handleActions);
        this.el.kanban.addEventListener('click', handleActions);
        this.el.theme.addEventListener('click', () => ThemeManager.toggle());
        
        document.getElementById('menu-toggle')?.addEventListener('click', () => {
            document.body.classList.toggle('menu-open'); document.body.classList.remove('calendar-open');
        });
        
        document.getElementById('clock-widget')?.addEventListener('click', () => {
            document.body.classList.toggle('calendar-open'); document.body.classList.remove('menu-open');
        });
        
        window.addEventListener('keydown', e => {
            if ((e.key === 'f' || e.key === 'F') && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') { this.focusMode = !this.focusMode; document.body.setAttribute('data-focus', this.focusMode); this.render(); }
            if ((e.key === 't' || e.key === 'T') && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') ThemeManager.toggle();
            if (e.key === 'Escape') { 
                this.el.input.value = ''; this.el.desc.value = '';
                this.el.priority.value = 'none'; this.el.type.value = 'none';
                this.el.descContainer.classList.add('hidden');
                this.currentDeadline = null; this.editingId = null;
                this.el.addBtn.innerText = 'Add Task';
                this.el.modal.classList.add('hidden');
            }
        });
    }

    startEdit(id) {
        const t = this.state.all.find(x => x.id === id);
        if (t) {
            this.editingId = id;
            this.el.input.value = t.title;
            this.el.desc.value = t.desc || '';
            if (t.desc) this.el.descContainer.classList.remove('hidden');
            this.el.priority.value = t.priority || 'none';
            this.el.type.value = t.category || 'none';
            this.currentDeadline = t.deadline || null;
            this.el.modalInput.value = t.deadline || '';
            this.el.addBtn.innerText = 'Update Task';
            this.el.input.focus();
        }
    }

    startClock() {
        const tE = document.getElementById('clock-time'), dE = document.getElementById('clock-date');
        const u = () => {
            const n = new Date();
            tE.innerText = n.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
            dE.innerText = n.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
        };
        setInterval(u, 1000); u();
    }

    render() {
        let tasks = this.state.all.filter(t => t.title.toLowerCase().includes(this.query));

        if (this.currentView === 'smart') {
            tasks = tasks.filter(t => t.priority === 'high' && t.status !== 'done');
        } else if (this.currentView === 'habits') {
            tasks = tasks.filter(t => t.type === 'habit');
        } else if (this.currentView === 'history') {
            tasks = tasks.filter(t => t.status === 'done');
        } else if (this.currentView === 'kanban') {
            tasks = tasks.filter(t => t.date === this.selectedDate && t.type !== 'habit');
        } else {
            tasks = tasks.filter(t => (t.date === this.selectedDate || (!t.date && this.selectedDate === new Date().toLocaleDateString('en-CA'))) && t.type !== 'habit');
        }

        if (this.filterType !== 'all') tasks = tasks.filter(t => t.category === this.filterType);

        tasks.sort((a, b) => {
            if (this.sortBy === 'oldest') return a.createdAt - b.createdAt;
            if (this.sortBy === 'newest') return b.createdAt - a.createdAt;
            if (this.sortBy === 'priority') {
                const map = { high: 3, medium: 2, low: 1, none: 0 };
                return (map[b.priority] || 0) - (map[a.priority] || 0);
            }
            return 0;
        });

        if (this.currentView === 'kanban') {
            this.el.list.classList.add('hidden');
            this.el.kanban.classList.remove('hidden');
            ['todo', 'in-progress', 'done'].forEach(status => {
                const col = this.el.kanban.querySelector(`.kanban-col[data-status="${status}"] .kanban-dropzone`);
                if (col) {
                    col.innerHTML = '';
                    tasks.filter(t => t.status === status).forEach(t => col.appendChild(Renderer.card(t)));
                }
            });
        } else {
            this.el.list.classList.remove('hidden');
            this.el.kanban.classList.add('hidden');
            this.el.list.innerHTML = '';
            let focusTask = null;
            if (this.focusMode) focusTask = tasks.find(t => t.status !== 'done' && t.priority === 'high') || tasks.find(t => t.status !== 'done') || null;
            tasks.forEach(t => this.el.list.appendChild(Renderer.card(t, focusTask && focusTask.id === t.id)));
        }

        const p = this.state.progress;
        this.el.progress.style.width = `${p}%`;
        this.el.progText.innerText = `${p}%`;
        const dp = this.state.dailyProgress;
        this.el.dailyProgress.style.width = `${dp}%`;
        this.el.dailyProgText.innerText = `${dp}%`;
        this.el.count.innerText = `${tasks.length} Tasks Found`;
    }
}

document.addEventListener('DOMContentLoaded', () => new App());
