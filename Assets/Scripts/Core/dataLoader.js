import { DataValidationError, validateBalanceData, validateSituationsData } from '../../Data/schemaValidator.js';

export function parseJsonStrict(rawText, fileName) {
  if (typeof rawText !== 'string' || rawText.trim().length === 0) {
    throw new DataValidationError(fileName, 'file', 'Tệp trống hoặc không đọc được nội dung.');
  }
  try {
    return JSON.parse(rawText);
  } catch (err) {
    throw new DataValidationError(fileName, 'JSON.parse', `Sai cú pháp JSON (${err.message}).`);
  }
}

export async function loadGameDataFromFetch(baseUrl = '.') {
  const balancePath = 'Assets/StreamingAssets/balance.json';
  const situationsPath = 'Assets/StreamingAssets/situations.json';

  const fetchText = async (relPath) => {
    let res;
    try {
      res = await fetch(`${baseUrl}/${relPath}`, { cache: 'no-cache' });
    } catch (err) {
      throw new DataValidationError(relPath, 'network', `Không thể truy cập tệp (${err.message}).`);
    }
    if (!res.ok) {
      throw new DataValidationError(relPath, 'http', `Không tìm thấy tệp (HTTP ${res.status}).`);
    }
    return res.text();
  };

  const [balanceRaw, situationsRaw] = await Promise.all([
    fetchText(balancePath),
    fetchText(situationsPath)
  ]);

  const balance = validateBalanceData(parseJsonStrict(balanceRaw, balancePath), balancePath);
  const situations = validateSituationsData(parseJsonStrict(situationsRaw, situationsPath), situationsPath);

  return { balance, situations };
}
