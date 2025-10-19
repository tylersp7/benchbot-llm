import type { NextApiHandler, NextApiRequest, NextApiResponse } from "next";

type RunApiOptions = {
  method?: string;
  query?: NextApiRequest["query"];
  body?: NextApiRequest["body"];
  headers?: NextApiRequest["headers"];
};

type MockResponse<T = unknown> = NextApiResponse<T> & {
  statusCode: number;
  _data: T | null;
};

function createResponse<T>(): MockResponse<T> {
  const res: Partial<MockResponse<T>> = {
    statusCode: 200,
    _data: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: T) {
      this._data = payload;
      return this;
    },
    send(payload: T) {
      this._data = payload;
      return this;
    },
    end() {
      return this;
    },
  };

  return res as MockResponse<T>;
}

export async function runApi<T = unknown>(
  handler: NextApiHandler<T>,
  options: RunApiOptions = {}
): Promise<MockResponse<T>> {
  const { method = "GET", query = {}, body = {}, headers = {} } = options;

  const req = {
    method,
    query,
    body,
    headers,
  } as Partial<NextApiRequest> as NextApiRequest;

  const res = createResponse<T>();

  await handler(req, res);

  return res;
}
