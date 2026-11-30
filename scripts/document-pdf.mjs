import { execFile } from 'node:child_process';
import { access, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const pdfLimit = 12 * 1024 * 1024;
export async function makeDocumentPdf(executable) {
  if (!executable) return undefined;
  try {
    if (!isAbsolute(executable)) throw new Error('Expected an absolute path.');
    await access(executable);
  } catch {
    console.error('DOCUMENT_SOFFICE is not available. Document previews will use HTML.');
    return undefined;
  }
  let running = 0;
  return async (docx) => {
    if (running >= 2) throw new Error('PDF converter is busy.');
    running++;
    const root = resolve(tmpdir());
    let folder;
    try {
      folder = await mkdtemp(join(root, 'nefio-pdf-'));
      const input = join(folder, 'document.docx');
      await writeFile(input, docx, { mode: 0o600 });
      await execute(executable, ['-env:UserInstallation=' + pathToFileURL(join(folder, 'profile')).href,
        '--headless', '--nologo', '--nodefault', '--norestore', '--convert-to', 'pdf:writer_pdf_Export', '--outdir', folder, input],
      { cwd: folder, timeout: 25000, windowsHide: true, maxBuffer: 128 * 1024 });
      const output = join(folder, 'document.pdf');
      if ((await stat(output)).size > pdfLimit) throw new Error('PDF limit exceeded.');
      const file = await readFile(output);
      if (file.subarray(0, 5).toString() !== '%PDF-') throw new Error('PDF conversion failed.');
      return file;
    } finally {
      running--;
      if (folder && dirname(resolve(folder)) === root) await rm(folder, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
    }
  };
}
