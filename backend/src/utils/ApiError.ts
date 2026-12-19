// Throw this anywhere in a route to send an error response with a status code.
// Example: throw new ApiError(404, "User not found");
export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
