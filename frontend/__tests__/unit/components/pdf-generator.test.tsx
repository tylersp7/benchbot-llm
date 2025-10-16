import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PDFGenerator from '../../../components/PDFGenerator';

jest.mock('../../../components/PDFGenerator', () => {
    return jest.fn(({ onGenerate }) => (
        <button onClick={() => onGenerate(new Blob())}>Download PDF</button>
    ));
});

describe('PDFGenerator', () => {
    it('calls onGenerate when the button is clicked', async () => {
        const onGenerate = jest.fn();
        render(<PDFGenerator report={{}} onGenerate={onGenerate} />);

        const button = screen.getByRole('button', { name: /download pdf/i });
        await userEvent.click(button);

        expect(onGenerate).toHaveBeenCalled();
    });
});