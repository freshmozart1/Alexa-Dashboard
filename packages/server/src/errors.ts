export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundError extends HttpError {
  constructor(message = 'Not found') {
    super(404, message);
  }
}

export class OfflineError extends HttpError {
  constructor(message = 'Device is offline') {
    super(409, message);
  }
}

export class UnsupportedError extends HttpError {
  constructor(message = 'Device does not support this capability') {
    super(422, message);
  }
}

export class GatewayTimeoutError extends HttpError {
  constructor(message = 'Device did not respond in time') {
    super(504, message);
  }
}
