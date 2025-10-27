import { createMocks } from "node-mocks-http";
import type { NextApiHandler, NextApiRequest, NextApiResponse } from "next";

type RunApiOptions = {
  method?: NextApiRequest["method"];
  query?: NextApiRequest["query"];
  body?: NextApiRequest["body"];
  headers?: NextApiRequest["headers"];
};

export type RunApiResponse<T = unknown> = NextApiResponse<T> & {
  _getJSONData: () => T;
  _getData: () => unknown;
  _getStatusCode: () => number;
};

export async function runApi<T = unknown>(
  handler: NextApiHandler<T>,
  options: RunApiOptions = {}
): Promise<RunApiResponse<T>> {
  const {
    method: requestMethod,
    query = {},
    body = {},
    headers = {},
  } = options;

  const method = (requestMethod ?? "GET") as NextApiRequest["method"];

  const { req, res } = createMocks<NextApiRequest, NextApiResponse<T>>({
    method,
    query,
    body,
    headers: headers as NextApiRequest["headers"],
  });

  await handler(req, res);

  return res as RunApiResponse<T>;
}
