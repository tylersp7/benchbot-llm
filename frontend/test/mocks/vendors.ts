const isJsdom =
  typeof window !== "undefined" && typeof window.document !== "undefined";

if (isJsdom) {
  jest.mock("jspdf", () => {
    return function jsPDF() {
      return {
        addFileToVFS: jest.fn(),
        addFont: jest.fn(),
        setFont: jest.fn(),
        text: jest.fn(),
        save: jest.fn(),
        output: () => new ArrayBuffer(8),
      };
    };
  });

  jest.mock("exceljs", () => {
    class Worksheet {
      columns: unknown[] = [];
      addRow = jest.fn();
    }

    class Workbook {
      worksheets: Worksheet[] = [];
      addWorksheet() {
        const sheet = new Worksheet();
        this.worksheets.push(sheet);
        return sheet;
      }

      xlsx = {
        writeBuffer: async () => new ArrayBuffer(8),
      };
    }

    return { Workbook };
  });
}
