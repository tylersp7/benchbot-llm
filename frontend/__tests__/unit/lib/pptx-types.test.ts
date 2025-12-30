import {
  SlideType,
  SlideConfig,
  PptxExportConfig,
  DEFAULT_SLIDE_CONFIG,
  PRESET_TEMPLATES,
} from '../../../lib/pptx-types';

describe('pptx-types', () => {
  describe('DEFAULT_SLIDE_CONFIG', () => {
    it('has 10 slide configurations', () => {
      expect(DEFAULT_SLIDE_CONFIG).toHaveLength(10);
    });

    it('has title slide first with order 0', () => {
      const titleSlide = DEFAULT_SLIDE_CONFIG.find((s) => s.type === 'title');
      expect(titleSlide).toBeDefined();
      expect(titleSlide?.order).toBe(0);
      expect(titleSlide?.enabled).toBe(true);
    });

    it('has closing slide last with order 99', () => {
      const closingSlide = DEFAULT_SLIDE_CONFIG.find((s) => s.type === 'closing');
      expect(closingSlide).toBeDefined();
      expect(closingSlide?.order).toBe(99);
      expect(closingSlide?.enabled).toBe(true);
    });

    it('has all slides enabled by default', () => {
      const allEnabled = DEFAULT_SLIDE_CONFIG.every((s) => s.enabled === true);
      expect(allEnabled).toBe(true);
    });

    it('has unique slide types', () => {
      const types = DEFAULT_SLIDE_CONFIG.map((s) => s.type);
      const uniqueTypes = new Set(types);
      expect(uniqueTypes.size).toBe(types.length);
    });

    it('has unique order values', () => {
      const orders = DEFAULT_SLIDE_CONFIG.map((s) => s.order);
      const uniqueOrders = new Set(orders);
      expect(uniqueOrders.size).toBe(orders.length);
    });

    it('includes all required slide types', () => {
      const expectedTypes: SlideType[] = [
        'title',
        'executive_summary',
        'kpi_overview',
        'forecast',
        'recommendations',
        'data_quality',
        'confidence',
        'methodology',
        'analyst_notes',
        'closing',
      ];

      expectedTypes.forEach((type) => {
        const slide = DEFAULT_SLIDE_CONFIG.find((s) => s.type === type);
        expect(slide).toBeDefined();
      });
    });

    it('has human-readable labels for all slides', () => {
      DEFAULT_SLIDE_CONFIG.forEach((slide) => {
        expect(slide.label).toBeTruthy();
        expect(slide.label.length).toBeGreaterThan(0);
      });
    });
  });

  describe('PRESET_TEMPLATES', () => {
    it('has 4 preset templates', () => {
      expect(Object.keys(PRESET_TEMPLATES)).toHaveLength(4);
    });

    it('has full_report preset with all slides enabled', () => {
      const fullReport = PRESET_TEMPLATES.full_report;
      expect(fullReport).toBeDefined();
      expect(fullReport.label).toBe('Full Report');
      const enabledCount = fullReport.slides.filter((s) => s.enabled).length;
      expect(enabledCount).toBe(10);
    });

    it('has executive_only preset with 4 slides enabled', () => {
      const executiveOnly = PRESET_TEMPLATES.executive_only;
      expect(executiveOnly).toBeDefined();
      expect(executiveOnly.label).toBe('Executive Summary');

      const enabledSlides = executiveOnly.slides.filter((s) => s.enabled);
      expect(enabledSlides).toHaveLength(4);

      const enabledTypes = enabledSlides.map((s) => s.type);
      expect(enabledTypes).toContain('title');
      expect(enabledTypes).toContain('executive_summary');
      expect(enabledTypes).toContain('kpi_overview');
      expect(enabledTypes).toContain('closing');
    });

    it('has kpis_and_forecasts preset with 4 slides enabled', () => {
      const kpisForecasts = PRESET_TEMPLATES.kpis_and_forecasts;
      expect(kpisForecasts).toBeDefined();
      expect(kpisForecasts.label).toBe('KPIs + Forecasts');

      const enabledSlides = kpisForecasts.slides.filter((s) => s.enabled);
      expect(enabledSlides).toHaveLength(4);

      const enabledTypes = enabledSlides.map((s) => s.type);
      expect(enabledTypes).toContain('title');
      expect(enabledTypes).toContain('kpi_overview');
      expect(enabledTypes).toContain('forecast');
      expect(enabledTypes).toContain('closing');
    });

    it('has data_deep_dive preset with 6 slides enabled', () => {
      const dataDeepDive = PRESET_TEMPLATES.data_deep_dive;
      expect(dataDeepDive).toBeDefined();
      expect(dataDeepDive.label).toBe('Data Deep Dive');

      const enabledSlides = dataDeepDive.slides.filter((s) => s.enabled);
      expect(enabledSlides).toHaveLength(6);

      const enabledTypes = enabledSlides.map((s) => s.type);
      expect(enabledTypes).toContain('title');
      expect(enabledTypes).toContain('kpi_overview');
      expect(enabledTypes).toContain('data_quality');
      expect(enabledTypes).toContain('confidence');
      expect(enabledTypes).toContain('methodology');
      expect(enabledTypes).toContain('closing');
    });

    it('all presets include title and closing slides', () => {
      Object.values(PRESET_TEMPLATES).forEach((preset) => {
        const titleSlide = preset.slides.find((s) => s.type === 'title');
        const closingSlide = preset.slides.find((s) => s.type === 'closing');

        expect(titleSlide?.enabled).toBe(true);
        expect(closingSlide?.enabled).toBe(true);
      });
    });

    it('all presets have human-readable labels', () => {
      Object.values(PRESET_TEMPLATES).forEach((preset) => {
        expect(preset.label).toBeTruthy();
        expect(preset.label.length).toBeGreaterThan(0);
      });
    });
  });

  describe('Type Definitions', () => {
    it('SlideConfig has correct structure', () => {
      const validSlideConfig: SlideConfig = {
        type: 'title',
        enabled: true,
        order: 0,
        label: 'Title Slide',
      };

      expect(validSlideConfig.type).toBe('title');
      expect(validSlideConfig.enabled).toBe(true);
      expect(validSlideConfig.order).toBe(0);
      expect(validSlideConfig.label).toBe('Title Slide');
    });

    it('PptxExportConfig has correct structure', () => {
      const validConfig: PptxExportConfig = {
        slides: DEFAULT_SLIDE_CONFIG,
      };

      expect(validConfig.slides).toBeDefined();
      expect(Array.isArray(validConfig.slides)).toBe(true);
    });
  });

  describe('Slide Ordering Logic', () => {
    it('can sort slides by order correctly', () => {
      const shuffled = [...DEFAULT_SLIDE_CONFIG].sort(() => Math.random() - 0.5);
      const sorted = shuffled.sort((a, b) => a.order - b.order);

      expect(sorted[0].type).toBe('title');
      expect(sorted[sorted.length - 1].type).toBe('closing');
    });

    it('can filter enabled slides correctly', () => {
      const customConfig = DEFAULT_SLIDE_CONFIG.map((s) =>
        s.type === 'recommendations' ? { ...s, enabled: false } : s
      );

      const enabledSlides = customConfig.filter((s) => s.enabled);
      expect(enabledSlides).toHaveLength(9);
      expect(enabledSlides.find((s) => s.type === 'recommendations')).toBeUndefined();
    });

    it('can create custom order correctly', () => {
      const customConfig = DEFAULT_SLIDE_CONFIG.map((s) => {
        if (s.type === 'forecast') return { ...s, order: 2 };
        if (s.type === 'kpi_overview') return { ...s, order: 3 };
        return s;
      });

      const sorted = customConfig.sort((a, b) => a.order - b.order);
      const middleSlides = sorted.filter(
        (s) => s.type !== 'title' && s.type !== 'closing'
      );

      // Forecast should now come before KPI Overview
      const forecastIndex = middleSlides.findIndex((s) => s.type === 'forecast');
      const kpiIndex = middleSlides.findIndex((s) => s.type === 'kpi_overview');
      expect(forecastIndex).toBeLessThan(kpiIndex);
    });
  });
});
